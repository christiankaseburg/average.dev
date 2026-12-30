import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  SERVER_EVENTS,
  isWeaponId,
  isWeaponStyle,
  type ChatMessageEventPayload,
  type PlayerBuildPayload,
  type ResourceNodeSnapshot,
  type StructureSnapshot,
  type WavePhase,
} from '@average.dev/palisade-shared';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { EngineAction } from '../../../../../engine/core/EngineActions';
import { joinPalisadeGameById } from '../../../../../network/colyseusClient';
import {
  onServerEvent,
  sendCommand,
} from '../../../../../network/protocolClient';
import {
  toBuildRejectedPayload,
  toChatMessagePayload,
  type RoomBridge,
  type RosterSyncPayload,
} from '../../../../../network/RoomBridge';

export interface UseRoomConnectionOptions {
  roomId: string;
  playerName: string;
  joinBuild?: PlayerBuildPayload;
  waitForJoinBuild?: boolean;
  bridge: RoomBridge;
  getRoomIfMatches: (roomId: string) => Room | null;
  setActiveRoom: (room: Room | null) => void;
  setActiveRoomRef: (room: Room | null) => void;
  dispatchViewport: (action: EngineAction) => void;
  onConnectStarted: () => void;
  onConnectFailed: (message: string) => void;
  onRosterSynced: (payload: RosterSyncPayload) => void;
  onStructuresSynced: (structures: StructureSnapshot[]) => void;
  onResourcesSynced: (resources: ResourceNodeSnapshot[]) => void;
  onWavePhaseChanged: (wavePhase: WavePhase, waveNumber: number, baseHp: number) => void;
  onChatMessage: (payload: ChatMessageEventPayload) => void;
  onWarning: (text: string) => void;
  onLocalSkillCooldown?: (cooldownSeconds: number) => void;
  intentionalLeaveRef: { current: boolean };
}

/**
 * Manages Colyseus room connection lifecycle, event forwarding into GameEngine,
 * kick/disband redirects, and incremental state syncing via RoomBridge.
 * Stores `playerName` in a ref so typing never tears down or rejoins the room.
 */
export function useRoomConnection({
  roomId,
  playerName,
  joinBuild,
  waitForJoinBuild = false,
  bridge,
  getRoomIfMatches,
  setActiveRoom,
  setActiveRoomRef,
  dispatchViewport,
  onConnectStarted,
  onConnectFailed,
  onRosterSynced,
  onStructuresSynced,
  onResourcesSynced,
  onWavePhaseChanged,
  onChatMessage,
  onWarning,
  onLocalSkillCooldown,
  intentionalLeaveRef,
}: UseRoomConnectionOptions): void {
  const navigate = useNavigate();
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const joinBuildRef = useRef(joinBuild);
  joinBuildRef.current = joinBuild;
  const kickedMessageRef = useRef<string | null>(null);

  const callbacksRef = useRef({
    onConnectStarted,
    onConnectFailed,
    onRosterSynced,
    onStructuresSynced,
    onResourcesSynced,
    onWavePhaseChanged,
    onChatMessage,
    onWarning,
    onLocalSkillCooldown,
    setActiveRoomRef,
  });
  callbacksRef.current = {
    onConnectStarted,
    onConnectFailed,
    onRosterSynced,
    onStructuresSynced,
    onResourcesSynced,
    onWavePhaseChanged,
    onChatMessage,
    onWarning,
    onLocalSkillCooldown,
    setActiveRoomRef,
  };

  useEffect(() => {
    if (waitForJoinBuild) {
      return;
    }
    let cancelled = false;
    let joinedRoom: Room | null = null;
    kickedMessageRef.current = null;
    bridge.reset();

    const syncRoom = (room: Room, forceRosterSync: boolean): void => {
      bridge.sync(room, forceRosterSync, {
        dispatchViewport,
        onRosterSynced: (payload) => callbacksRef.current.onRosterSynced(payload),
        onStructuresSynced: (structures) =>
          callbacksRef.current.onStructuresSynced(structures),
        onResourcesSynced: (resources) =>
          callbacksRef.current.onResourcesSynced(resources),
        onWavePhaseChanged: (wavePhase, waveNumber, baseHp) =>
          callbacksRef.current.onWavePhaseChanged(wavePhase, waveNumber, baseHp),
      });
    };

    const connect = async (): Promise<void> => {
      callbacksRef.current.onConnectStarted();
      try {
        const existing = getRoomIfMatches(roomId);
        const room =
          existing ??
          (await joinPalisadeGameById(roomId, {
            playerName: playerNameRef.current.trim() || undefined,
            ...(joinBuildRef.current ? { build: joinBuildRef.current } : {}),
          }));

        if (cancelled) {
          if (!existing) {
            await room.leave();
          }
          return;
        }

        joinedRoom = room;
        setActiveRoom(room);
        callbacksRef.current.setActiveRoomRef(room);
        syncRoom(room, true);

        room.onStateChange(() => {
          if (!cancelled) {
            syncRoom(room, false);
          }
        });

        onServerEvent(room, SERVER_EVENTS.BUILD_REJECTED, (rawPayload) => {
          if (cancelled) {
            return;
          }
          const payload = toBuildRejectedPayload(rawPayload);
          dispatchViewport({
            type: 'event/emitted',
            event: { type: SERVER_EVENTS.BUILD_REJECTED, payload },
          });
          callbacksRef.current.onWarning(payload.message);
        });

        onServerEvent(room, SERVER_EVENTS.CHAT_MESSAGE, (rawPayload) => {
          if (cancelled) {
            return;
          }
          const payload = toChatMessagePayload(rawPayload);
          if (payload) {
            callbacksRef.current.onChatMessage(payload);
          }
        });

        onServerEvent(room, SERVER_EVENTS.PLAYER_ATTACK, (payload) => {
          if (
            cancelled ||
            !payload ||
            !payload.sessionId ||
            payload.sessionId === room.sessionId
          ) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:player:attack',
              sessionId: payload.sessionId,
              comboStep: payload.comboStep === 2 ? 2 : 1,
              buffered: Boolean(payload.buffered),
              weaponStyle: isWeaponStyle(payload.weaponStyle)
                ? payload.weaponStyle
                : undefined,
              weaponId: isWeaponId(payload.weaponId) ? payload.weaponId : undefined,
              aimYaw: payload.aimYaw,
            },
          });
        });

        onServerEvent(room, SERVER_EVENTS.PLAYER_SKILL_CAST, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          if (payload.sessionId === room.sessionId && payload.cooldownSeconds > 0) {
            callbacksRef.current.onLocalSkillCooldown?.(payload.cooldownSeconds);
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:player:skill_cast', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.PLAYER_SKILL_LAUNCH, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:player:skill_launch', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.PLAYER_SKILL_IMPACT, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:player:skill_impact', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.COMBAT_HIT, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:combat:hit', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.NPC_ATTACK, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:npc:attack', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.NPC_SPECIAL_ATTACK, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:npc:special_attack', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.PROJECTILE_IMPACT, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:projectile:impact', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.STRUCTURE_HIT, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:structure:hit', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.STRUCTURE_DESTROYED, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:structure:destroyed', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.STRUCTURE_UPGRADED, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:structure:upgraded', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.STRUCTURE_ATTACK, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:structure:attack', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.NPC_BUFF_PULSE, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:npc:buff_pulse', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.NPC_HAZARD_ZONE, (payload) => {
          if (cancelled || !payload) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: { type: 'evt:npc:hazard_zone', payload },
          });
        });

        onServerEvent(room, SERVER_EVENTS.PLAYER_PING, (record) => {
          if (cancelled || typeof record?.seq !== 'number') {
            return;
          }
          sendCommand(room, CLIENT_COMMANDS.PLAYER_PONG, { seq: record.seq });
        });

        onServerEvent(room, SERVER_EVENTS.LOBBY_KICKED, (record) => {
          if (cancelled) {
            return;
          }
          kickedMessageRef.current = record?.kickedByName
            ? `You were kicked from the lobby by ${record.kickedByName}.`
            : 'You were kicked from the lobby by the party leader.';
        });

        onServerEvent(room, SERVER_EVENTS.LOBBY_DISBANDED, (record) => {
          if (cancelled) {
            return;
          }
          kickedMessageRef.current = record?.disbandedByName
            ? `The lobby was disbanded by ${record.disbandedByName}.`
            : 'The lobby was disbanded by the party leader.';
        });

        room.onError((_code: number, message?: string) => {
          if (cancelled || intentionalLeaveRef.current) {
            return;
          }
          callbacksRef.current.onConnectFailed(
            message || 'Lost connection to the game server.'
          );
        });

        room.onLeave((code: number) => {
          if (cancelled || intentionalLeaveRef.current) {
            return;
          }
          callbacksRef.current.setActiveRoomRef(null);
          setActiveRoom(null);
          if (code === 4001 || code === 4002 || kickedMessageRef.current) {
            const kickedMessage =
              kickedMessageRef.current ??
              (code === 4002
                ? 'The lobby was disbanded by the party leader.'
                : 'You were kicked from the lobby by the party leader.');
            kickedMessageRef.current = null;
            navigate('/game', { state: { kickedMessage } });
            return;
          }
          callbacksRef.current.onConnectFailed(
            code === 1000
              ? 'Disconnected from the game room.'
              : 'Connection to the game server was lost. The room may have closed.'
          );
        });
      } catch (error: unknown) {
        if (cancelled) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Could not join this game. It may have ended after all players left.';
        callbacksRef.current.onConnectFailed(message);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (joinedRoom) {
        joinedRoom.removeAllListeners();
      }
    };
  }, [
    bridge,
    dispatchViewport,
    getRoomIfMatches,
    intentionalLeaveRef,
    navigate,
    roomId,
    setActiveRoom,
    waitForJoinBuild,
  ]);
}
