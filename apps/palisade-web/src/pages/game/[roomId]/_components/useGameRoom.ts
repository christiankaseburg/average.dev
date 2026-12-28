import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  CORE_STRUCTURES,
  MATCH_PRELOAD_ASSET_KEYS,
  MAX_CHAT_HISTORY,
  SERVER_EVENTS,
  SIM_RATE_HZ,
  isWeaponStyle,
  normalizeYaw,
  sanitizeChatSendPayload,
  type BuildRejectedEventPayload,
  type ChatMessageEventPayload,
  type PlayerAction,
  type PlayerAttackEventPayload,
  type PlayerInputPayload,
  type StructurePlacementInput,
  type StructureSnapshot,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAssetPreloader } from '../../../../assets/useAssetPreloader';
import { useBuildMode } from '../../../../components/builder/useBuildMode';
import { useAttackInput } from '../../../../components/combat/useAttackInput';
import type { ChatFilter } from '../../../../components/chat/ChatBox';
import type { CameraModeId } from '../../../../engine/camera/CameraMode';
import type { RenderPlayerCharacter } from '../../../../engine/core/SceneLayer';
import {
  KeyboardMovementInput,
  type MovementKeyState,
} from '../../../../engine/input/KeyboardMovementInput';
import { useGameSession } from '../../../../context/GameSessionContext';
import { usePalisadeViewportController } from '../../../../context/PalisadeViewportContext';
import { joinPalisadeGameById } from '../../../../network/colyseusClient';

interface RawPlayerBoxState {
  sessionId?: string;
  name?: string;
  color?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  vx?: number;
  vz?: number;
  action?: string;
  weaponStyle?: string;
  lastInputSeq?: number;
  joinOrder?: number;
}

interface RawStructureState {
  id?: string;
  structureId?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  ownerSessionId?: string;
  createdAt?: number;
}

interface RawPalisadeState {
  gameName?: string;
  players?: Iterable<RawPlayerBoxState> & {
    forEach?: (cb: (player: RawPlayerBoxState, key: string) => void) => void;
  };
  structures?: Iterable<RawStructureState> & {
    forEach?: (cb: (structure: RawStructureState, key: string) => void) => void;
  };
}

function buildStructuresSignature(structures: StructureSnapshot[]): string {
  return structures
    .map((s) => `${s.id}:${s.structureId}:${s.x}:${s.z}:${s.rotationY}`)
    .join('|');
}

function extractStructures(room: Room): StructureSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.structures) {
    return [];
  }

  const structures: StructureSnapshot[] = [];
  const collect = (item: RawStructureState, key: string): void => {
    const id = item.id || key;
    if (!id || !item.structureId) {
      return;
    }
    structures.push({
      id,
      structureId: item.structureId,
      x: typeof item.x === 'number' ? item.x : 0,
      y: typeof item.y === 'number' ? item.y : 0,
      z: typeof item.z === 'number' ? item.z : 0,
      rotationY: typeof item.rotationY === 'number' ? item.rotationY : 0,
      ownerSessionId: item.ownerSessionId || '',
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
    });
  };

  if (typeof rawState.structures.forEach === 'function') {
    rawState.structures.forEach(collect);
  } else {
    let idx = 0;
    for (const item of rawState.structures) {
      collect(item, item.id || String(idx));
      idx += 1;
    }
  }

  structures.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return structures;
}

function buildRosterSignature(gameName: string, players: RenderPlayerCharacter[]): string {
  const playerPart = players
    .map(
      (p) =>
        `${p.sessionId}:${p.name}:${p.color}:${p.weaponStyle ?? 'unarmed'}:${p.isLocal ? '1' : '0'}`
    )
    .join('|');
  return `${gameName}::${playerPart}`;
}

function extractPlayers(room: Room): RenderPlayerCharacter[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.players) {
    return [];
  }

  const players: Array<RenderPlayerCharacter & { joinOrder: number }> = [];
  const collect = (player: RawPlayerBoxState, key: string): void => {
    const sessionId = player.sessionId || key;
    const action: PlayerAction = player.action === 'move' ? 'move' : 'idle';
    const weaponStyle: WeaponStyle = isWeaponStyle(player.weaponStyle)
      ? player.weaponStyle
      : 'unarmed';
    players.push({
      sessionId,
      name: player.name || 'Settler',
      color: player.color || '#2F855A',
      x: typeof player.x === 'number' ? player.x : 0,
      y: typeof player.y === 'number' ? player.y : 0.5,
      z: typeof player.z === 'number' ? player.z : 0,
      rotationY: typeof player.rotationY === 'number' ? player.rotationY : 0,
      vx: typeof player.vx === 'number' ? player.vx : 0,
      vz: typeof player.vz === 'number' ? player.vz : 0,
      action,
      weaponStyle,
      lastInputSeq: typeof player.lastInputSeq === 'number' ? player.lastInputSeq : 0,
      joinOrder: typeof player.joinOrder === 'number' ? player.joinOrder : 0,
      isLocal: sessionId === room.sessionId,
    });
  };

  if (typeof rawState.players.forEach === 'function') {
    rawState.players.forEach(collect);
  } else {
    let idx = 0;
    for (const player of rawState.players) {
      collect(player, player.sessionId || String(idx));
      idx += 1;
    }
  }

  players.sort((a, b) => a.joinOrder - b.joinOrder);
  return players.map(({ joinOrder: _order, ...rest }) => rest);
}

function toBuildRejectedPayload(raw: unknown): BuildRejectedEventPayload {
  if (typeof raw === 'object' && raw !== null) {
    const record = raw as Partial<BuildRejectedEventPayload>;
    if (typeof record.reason === 'string' && typeof record.message === 'string') {
      return {
        reason: record.reason,
        message: record.message,
        ...(typeof record.structureId === 'string'
          ? { structureId: record.structureId }
          : {}),
      };
    }
  }
  return {
    reason: 'invalid_payload',
    message: 'Build action was rejected by the server.',
  };
}

function toChatMessagePayload(raw: unknown): ChatMessageEventPayload | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as Partial<ChatMessageEventPayload>;
  if (
    typeof record.id !== 'string' ||
    typeof record.text !== 'string' ||
    (record.kind !== 'player' && record.kind !== 'system' && record.kind !== 'warning')
  ) {
    return null;
  }
  return {
    id: record.id,
    kind: record.kind,
    text: record.text,
    timestamp: typeof record.timestamp === 'number' ? record.timestamp : Date.now(),
    ...(typeof record.senderName === 'string' ? { senderName: record.senderName } : {}),
    ...(typeof record.senderColor === 'string' ? { senderColor: record.senderColor } : {}),
    ...(typeof record.senderSessionId === 'string'
      ? { senderSessionId: record.senderSessionId }
      : {}),
  };
}

function appendChatMessage(
  messages: ChatMessageEventPayload[],
  entry: ChatMessageEventPayload
): ChatMessageEventPayload[] {
  const next = [...messages, entry];
  if (next.length > MAX_CHAT_HISTORY) {
    return next.slice(next.length - MAX_CHAT_HISTORY);
  }
  return next;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy copy for non-HTTPS LAN URLs on mobile
    }
  }

  try {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch {
    return false;
  }
}

type ConnectionStatus = 'connecting' | 'connected' | 'error';

interface GameRoomState {
  status: ConnectionStatus;
  gameName: string;
  players: RenderPlayerCharacter[];
  structures: StructureSnapshot[];
  chatMessages: ChatMessageEventPayload[];
  chatFilter: ChatFilter;
  isChatOpen: boolean;
  unreadChatCount: number;
  error: string;
  notice: string;
  copied: boolean;
}

type GameRoomAction =
  | { type: 'CONNECT_STARTED' }
  | { type: 'STATE_SYNCED'; payload: { gameName: string; players: RenderPlayerCharacter[] } }
  | { type: 'STRUCTURES_SYNCED'; payload: StructureSnapshot[] }
  | { type: 'CHAT_MESSAGE_ADDED'; payload: ChatMessageEventPayload }
  | { type: 'CHAT_TOGGLED' }
  | { type: 'CHAT_FILTER_CHANGED'; payload: ChatFilter }
  | { type: 'CONNECT_FAILED'; payload: string }
  | { type: 'SET_NOTICE'; payload: string }
  | { type: 'SET_COPIED'; payload: boolean };

function roomReducer(state: GameRoomState, action: GameRoomAction): GameRoomState {
  switch (action.type) {
    case 'CONNECT_STARTED':
      return {
        ...state,
        status: 'connecting',
        chatMessages: [],
        unreadChatCount: 0,
        error: '',
        notice: '',
      };
    case 'STATE_SYNCED':
      return {
        ...state,
        status: 'connected',
        gameName: action.payload.gameName,
        players: action.payload.players,
        error: '',
      };
    case 'STRUCTURES_SYNCED':
      return { ...state, structures: action.payload };
    case 'CHAT_MESSAGE_ADDED':
      return {
        ...state,
        chatMessages: appendChatMessage(state.chatMessages, action.payload),
        unreadChatCount: state.isChatOpen ? 0 : state.unreadChatCount + 1,
      };
    case 'CHAT_TOGGLED': {
      const nextOpen = !state.isChatOpen;
      return {
        ...state,
        isChatOpen: nextOpen,
        unreadChatCount: nextOpen ? 0 : state.unreadChatCount,
      };
    }
    case 'CHAT_FILTER_CHANGED':
      return { ...state, chatFilter: action.payload };
    case 'CONNECT_FAILED':
      return { ...state, status: 'error', error: action.payload, notice: '' };
    case 'SET_NOTICE':
      return { ...state, notice: action.payload };
    case 'SET_COPIED':
      return { ...state, copied: action.payload };
    default:
      return state;
  }
}

export function useGameRoom(roomId: string) {
  const navigate = useNavigate();
  const {
    playerName,
    consumeRoomIfMatches,
    setActiveRoom,
    leaveActiveRoom,
  } = useGameSession();
  const preload = useAssetPreloader(MATCH_PRELOAD_ASSET_KEYS, true);
  const viewport = usePalisadeViewportController({ localSimulationMode: 'networked' });
  const {
    dispatch: dispatchViewport,
    engineRef: viewportEngineRef,
    recordSentInput: recordViewportSentInput,
  } = viewport;
  const [activeRoomRef, setActiveRoomRef] = useState<Room | null>(null);
  const [localWeaponStyle, setLocalWeaponStyle] = useState<WeaponStyle>('unarmed');
  const movementInputRef = useRef<KeyboardMovementInput | null>(null);
  const rosterSignatureRef = useRef('');
  const structuresSignatureRef = useRef('');
  const inputSeqRef = useRef(0);
  const lastSentYawRef = useRef(0);
  const lastSentHasAimRef = useRef(false);
  const lastSentMovingRef = useRef(false);
  const intentionalLeaveRef = useRef(false);
  const copiedTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const localEventSeqRef = useRef(0);
  const isChatOpenRef = useRef(true);

  const [state, dispatch] = useReducer(roomReducer, {
    status: 'connecting',
    gameName: 'Palisade Game',
    players: [],
    structures: [],
    chatMessages: [],
    chatFilter: 'all',
    isChatOpen: true,
    unreadChatCount: 0,
    error: '',
    notice: '',
    copied: false,
  });
  isChatOpenRef.current = state.isChatOpen;

  const showBuildNotice = useCallback((message: string): void => {
    dispatch({ type: 'SET_NOTICE', payload: message });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      dispatch({ type: 'SET_NOTICE', payload: '' });
    }, 3500);
  }, []);

  const pushLocalChatWarning = useCallback(
    (text: string): void => {
      localEventSeqRef.current += 1;
      dispatch({
        type: 'CHAT_MESSAGE_ADDED',
        payload: {
          id: `local_warn_${localEventSeqRef.current}`,
          kind: 'warning',
          text,
          timestamp: Date.now(),
        },
      });
      if (!isChatOpenRef.current) {
        showBuildNotice(text);
      }
    },
    [showBuildNotice]
  );

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/game/${encodeURIComponent(roomId)}`
      : `/game/${encodeURIComponent(roomId)}`;

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let joinedRoom: Room | null = null;
    intentionalLeaveRef.current = false;
    rosterSignatureRef.current = '';
    structuresSignatureRef.current = '';

    const syncSnapshot = (room: Room, forceRosterSync: boolean): void => {
      const rawState = room.state as RawPalisadeState | undefined;
      const gameName = rawState?.gameName || 'Palisade Game';
      const players = extractPlayers(room);
      const structures = extractStructures(room);

      // Push continuous transforms directly to the 3D engine to avoid 20Hz React re-renders.
      dispatchViewport({ type: 'world/playersSynced', players });

      const nextStructuresSignature = buildStructuresSignature(structures);
      if (forceRosterSync || nextStructuresSignature !== structuresSignatureRef.current) {
        structuresSignatureRef.current = nextStructuresSignature;
        dispatchViewport({ type: 'world/structuresSynced', structures });
        dispatch({ type: 'STRUCTURES_SYNCED', payload: structures });
      }

      const nextSignature = buildRosterSignature(gameName, players);
      if (forceRosterSync || nextSignature !== rosterSignatureRef.current) {
        rosterSignatureRef.current = nextSignature;
        dispatch({
          type: 'STATE_SYNCED',
          payload: { gameName, players },
        });
      }
    };

    const connect = async (): Promise<void> => {
      dispatch({ type: 'CONNECT_STARTED' });
      try {
        const existing = consumeRoomIfMatches(roomId);
        const room =
          existing ??
          (await joinPalisadeGameById(roomId, {
            playerName: playerName.trim() || undefined,
          }));

        if (cancelled) {
          if (!existing) {
            await room.leave();
          }
          return;
        }

        joinedRoom = room;
        setActiveRoom(room);
        setActiveRoomRef(room);
        syncSnapshot(room, true);

        room.onStateChange(() => {
          if (!cancelled) {
            syncSnapshot(room, false);
          }
        });

        room.onMessage(SERVER_EVENTS.BUILD_REJECTED, (rawPayload: unknown) => {
          if (cancelled) {
            return;
          }
          const payload = toBuildRejectedPayload(rawPayload);
          dispatchViewport({
            type: 'event/emitted',
            event: { type: SERVER_EVENTS.BUILD_REJECTED, payload },
          });
          pushLocalChatWarning(payload.message);
        });

        room.onMessage(SERVER_EVENTS.CHAT_MESSAGE, (rawPayload: unknown) => {
          if (cancelled) {
            return;
          }
          const payload = toChatMessagePayload(rawPayload);
          if (payload) {
            dispatch({ type: 'CHAT_MESSAGE_ADDED', payload });
          }
        });

        room.onMessage(SERVER_EVENTS.PLAYER_ATTACK, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          const payload = rawPayload as Partial<PlayerAttackEventPayload>;
          // Local player already triggers immediately for zero latency; skip self-echo.
          if (!payload.sessionId || payload.sessionId === room.sessionId) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:player:attack',
              sessionId: payload.sessionId,
              comboStep: payload.comboStep === 2 ? 2 : 1,
              weaponStyle: isWeaponStyle(payload.weaponStyle)
                ? payload.weaponStyle
                : undefined,
            },
          });
        });

        room.onError((_code: number, message?: string) => {
          if (cancelled || intentionalLeaveRef.current) {
            return;
          }
          dispatch({
            type: 'CONNECT_FAILED',
            payload: message || 'Lost connection to the game server.',
          });
        });

        room.onLeave((code: number) => {
          if (cancelled || intentionalLeaveRef.current) {
            return;
          }
          setActiveRoomRef(null);
          setActiveRoom(null);
          dispatch({
            type: 'CONNECT_FAILED',
            payload:
              code === 1000
                ? 'Disconnected from the game room.'
                : 'Connection to the game server was lost. The room may have closed.',
          });
        });
      } catch (error: unknown) {
        if (cancelled) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Could not join this game. It may have ended after all players left.';
        dispatch({ type: 'CONNECT_FAILED', payload: message });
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
    consumeRoomIfMatches,
    dispatchViewport,
    playerName,
    pushLocalChatWarning,
    roomId,
    setActiveRoom,
  ]);

  useEffect(() => {
    if (!activeRoomRef || state.status !== 'connected' || preload.status !== 'ready') {
      return;
    }

    const inputTracker = new KeyboardMovementInput();
    movementInputRef.current = inputTracker;
    const tickIntervalMs = Math.round(1000 / SIM_RATE_HZ);

    const sendMovementInput = (keys: MovementKeyState): void => {
      const movementContext = viewportEngineRef.current?.getCameraMovementContext();
      const cameraYaw = movementContext?.cameraYaw ?? 0;
      const aimRotationY = movementContext?.facingYawOverride;
      const isMoving = keys.forward || keys.backward || keys.left || keys.right;
      inputSeqRef.current += 1;
      lastSentYawRef.current = cameraYaw;
      lastSentHasAimRef.current = aimRotationY !== undefined;
      lastSentMovingRef.current = isMoving;

      const payload: PlayerInputPayload = {
        forward: keys.forward,
        backward: keys.backward,
        left: keys.left,
        right: keys.right,
        cameraYaw,
        seq: inputSeqRef.current,
      };
      if (aimRotationY !== undefined) {
        payload.aimRotationY = aimRotationY;
      }

      activeRoomRef.send(CLIENT_COMMANDS.PLAYER_INPUT, payload);
      // Omit explicit dtSeconds so LocalPlayerPredictor measures true elapsed time between sends.
      recordViewportSentInput(payload);
    };

    const unsubscribe = inputTracker.subscribe((keys) => {
      sendMovementInput(keys);
    });

    const intervalId = window.setInterval(() => {
      const keys = inputTracker.getState();
      const isMoving = keys.forward || keys.backward || keys.left || keys.right;
      const movementContext = viewportEngineRef.current?.getCameraMovementContext();
      const currentYaw = movementContext?.cameraYaw ?? 0;
      const currentHasAim = movementContext?.facingYawOverride !== undefined;
      const yawChanged = Math.abs(normalizeYaw(currentYaw - lastSentYawRef.current)) > 0.02;
      const aimModeChanged = currentHasAim !== lastSentHasAimRef.current;

      if (isMoving || lastSentMovingRef.current || yawChanged || aimModeChanged) {
        sendMovementInput(keys);
      }
    }, tickIntervalMs);

    return () => {
      window.clearInterval(intervalId);
      unsubscribe();
      inputTracker.dispose();
      movementInputRef.current = null;
    };
  }, [
    activeRoomRef,
    preload.status,
    recordViewportSentInput,
    state.status,
    viewportEngineRef,
  ]);

  const handlePlaceStructures = useCallback(
    (placements: StructurePlacementInput[]): void => {
      if (!activeRoomRef || placements.length === 0) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.BUILD_PLACE, { placements });
    },
    [activeRoomRef]
  );

  const handleRemoveStructure = useCallback(
    (structureId: string): void => {
      if (!activeRoomRef || !structureId) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.BUILD_REMOVE, { structureId });
    },
    [activeRoomRef]
  );

  const handleSendChatMessage = useCallback(
    (text: string): void => {
      if (!activeRoomRef) {
        return;
      }
      const sanitized = sanitizeChatSendPayload({ text });
      if (!sanitized) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.CHAT_SEND, sanitized);
    },
    [activeRoomRef]
  );

  const handleToggleChat = useCallback((): void => {
    dispatch({ type: 'CHAT_TOGGLED' });
  }, []);

  const handleChangeChatFilter = useCallback((filter: ChatFilter): void => {
    dispatch({ type: 'CHAT_FILTER_CHANGED', payload: filter });
  }, []);

  const isConnected = Boolean(activeRoomRef) && state.status === 'connected';
  const isAssetsReady = preload.status === 'ready';
  const buildMode = useBuildMode({
    catalog: CORE_STRUCTURES,
    structures: state.structures,
    engine: viewport.engine,
    localSessionId: activeRoomRef?.sessionId ?? null,
    enabled: isConnected && isAssetsReady,
    onPlaceStructures: handlePlaceStructures,
    onRemoveStructure: handleRemoveStructure,
    onPlacementBlocked: pushLocalChatWarning,
  });

  const handleSelectWeaponStyle = useCallback(
    (style: WeaponStyle): void => {
      setLocalWeaponStyle(style);
      activeRoomRef?.send(CLIENT_COMMANDS.PLAYER_WEAPON, { weaponStyle: style });
    },
    [activeRoomRef]
  );

  const handleLocalAttack = useCallback(
    (weaponStyle: WeaponStyle): void => {
      if (!activeRoomRef) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.PLAYER_ATTACK, {
        comboStep: 1,
        weaponStyle,
      });
    },
    [activeRoomRef]
  );

  useAttackInput({
    engine: viewport.engine,
    localSessionId: activeRoomRef?.sessionId ?? null,
    weaponStyle: localWeaponStyle,
    enabled: isConnected && isAssetsReady,
    isBuildMode: buildMode.isBuildMode,
    onAttack: handleLocalAttack,
  });

  const localPlayerName =
    state.players.find((player) => player.isLocal)?.name || playerName.trim() || 'Settler';

  const getMovementInput = useCallback((): MovementKeyState | null => {
    return movementInputRef.current?.getState() ?? null;
  }, []);

  const handleCopyShareLink = useCallback(async (): Promise<void> => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      dispatch({ type: 'SET_COPIED', payload: true });
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        dispatch({ type: 'SET_COPIED', payload: false });
      }, 2000);
    }
  }, [shareUrl]);

  const handleLeaveGame = useCallback(async (): Promise<void> => {
    intentionalLeaveRef.current = true;
    await leaveActiveRoom();
    setActiveRoomRef(null);
    navigate('/game');
  }, [leaveActiveRoom, navigate]);

  const handleResetCamera = useCallback((): void => {
    dispatchViewport({ type: 'camera/reset' });
  }, [dispatchViewport]);

  const handleChangeCameraMode = useCallback(
    (mode: CameraModeId): void => {
      // Switch synchronously inside the click gesture so OTS can acquire Pointer Lock.
      dispatchViewport({ type: 'camera/modeSet', mode });
    },
    [dispatchViewport]
  );

  return {
    state,
    roomId,
    shareUrl,
    localPlayerName,
    viewport,
    preload,
    isConnected,
    buildCatalog: CORE_STRUCTURES,
    buildMode,
    localWeaponStyle,
    handleSelectWeaponStyle,
    getMovementInput,
    handleCopyShareLink,
    handleLeaveGame,
    handleResetCamera,
    handleChangeCameraMode,
    handleToggleChat,
    handleChangeChatFilter,
    handleSendChatMessage,
    handleBackToLobby: () => navigate('/game'),
  };
}
