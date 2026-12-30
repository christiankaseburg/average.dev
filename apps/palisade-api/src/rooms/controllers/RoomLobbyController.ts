import type { Client } from 'colyseus';
import {
  DEFAULT_GAME_NAME,
  MAP_GAME_LIMITS,
  MAX_GAME_NAME_LENGTH,
  PLAYER_MAX_HP,
  SERVER_EVENTS,
  computeMapPlayerSpawnPosition,
  getGameModeDescriptor,
  getMapDefinition,
  isCharacterBuildType,
  isGameModeId,
  resolveWeaponDefinition,
  sanitizeDisplayName,
  type LobbyReadyPayload,
  type LobbyTargetPayload,
  type LobbyUpdateSettingsPayload,
} from '@average.dev/palisade-shared';
import { createGameModeHandler } from '../../modes';
import type { BuildingController } from './BuildingController';
import type { CombatController } from './CombatController';
import type { PlayerSimulationController } from './PlayerSimulationController';
import {
  applyBuildToPlayerSchema,
  applyClassFallbackToPlayerSchema,
  sanitizeWeaponForPlayer,
} from './applyPlayerBuild';
import type { RoomRuntimeContext } from './types';

const KICK_CLOSE_CODE = 4001;
const DISBAND_CLOSE_CODE = 4002;

/**
 * Manages lobby readiness, match start/reset/end lifecycle, leader transfer,
 * kicking, map/mode settings updates, and party disbanding.
 */
export class RoomLobbyController {
  constructor(
    private readonly ctx: RoomRuntimeContext,
    private readonly combat: CombatController,
    private readonly playerSim: PlayerSimulationController,
    private readonly building: BuildingController
  ) {}

  handleLobbyReady(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    const player = state.players.get(client.sessionId);
    if (!player || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<LobbyReadyPayload>;
    if (!isCharacterBuildType(record.buildType)) {
      return;
    }

    if (state.phase === 'playing' && player.hasChosenBuild) {
      return;
    }

    if (record.build) {
      applyBuildToPlayerSchema(player, record.build, record.buildType);
    } else {
      applyClassFallbackToPlayerSchema(player, record.buildType);
    }
    player.hasChosenBuild = true;

    this.combat.resetPlayerCombat(client.sessionId, player.weaponStyle);

    if (state.phase === 'lobby') {
      player.ready = Boolean(record.ready);
      return;
    }

    // Mid-match late joiner spawning after choosing build
    player.ready = true;
    player.spectating = false;
    const modeHandler = this.ctx.getModeHandler();
    if (modeHandler.onPlayerReadyInMatch) {
      player.hp = PLAYER_MAX_HP;
      player.maxHp = PLAYER_MAX_HP;
      player.alive = true;
      player.action = 'idle';
      modeHandler.onPlayerReadyInMatch(this.ctx.getModeContext(), player);
      return;
    }

    const spawn = computeMapPlayerSpawnPosition(
      this.ctx.getActiveMap(),
      player.joinOrder,
      this.ctx.getPlayerSpawnMinRadius()
    );
    player.hp = PLAYER_MAX_HP;
    player.maxHp = PLAYER_MAX_HP;
    player.alive = true;
    player.action = 'idle';
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.vx = 0;
    player.vz = 0;
    this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_RESPAWN, {
      sessionId: client.sessionId,
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
    });
  }

  handleLobbyStart(client: Client): void {
    const state = this.ctx.state;
    const descriptor = getGameModeDescriptor(state.gameMode);
    if (
      state.phase !== 'lobby' ||
      client.sessionId !== state.hostSessionId ||
      state.players.size < descriptor.minPlayers
    ) {
      return;
    }

    let allReady = true;
    state.players.forEach((player) => {
      if (!player.ready) {
        allReady = false;
      }
    });
    if (!allReady) {
      return;
    }

    state.phase = 'playing';
    this.ctx.syncMapResources();
    this.ctx.getModeHandler().onMatchStart(this.ctx.getModeContext());
    this.ctx.rebuildMapCollision();
    this.resetCombatArena();
    this.ctx.getModeHandler().onArenaReady?.(this.ctx.getModeContext());
    void this.ctx.refreshMetadata();
    this.ctx.broadcastSystemMessage('Match started! Fight!');
  }

  handleLobbyTransferLeader(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    if (client.sessionId !== state.hostSessionId) {
      return;
    }
    if (typeof payload !== 'object' || payload === null) {
      return;
    }
    const { targetSessionId } = payload as Partial<LobbyTargetPayload>;
    if (
      typeof targetSessionId !== 'string' ||
      targetSessionId === client.sessionId ||
      !state.players.has(targetSessionId)
    ) {
      return;
    }
    const nextHost = state.players.get(targetSessionId);
    if (!nextHost) {
      return;
    }
    state.hostSessionId = targetSessionId;
    void this.ctx.refreshMetadata();
    this.ctx.broadcastSystemMessage(`${nextHost.name} is now the party leader.`);
  }

  handleLobbyKick(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    if (client.sessionId !== state.hostSessionId) {
      return;
    }
    if (typeof payload !== 'object' || payload === null) {
      return;
    }
    const { targetSessionId } = payload as Partial<LobbyTargetPayload>;
    if (typeof targetSessionId !== 'string' || targetSessionId === client.sessionId) {
      return;
    }
    const targetPlayer = state.players.get(targetSessionId);
    if (!targetPlayer) {
      return;
    }
    const hostPlayer = state.players.get(client.sessionId);
    const kickedByName = hostPlayer?.name ?? 'Party Leader';
    const targetClient = this.ctx
      .getClients()
      .find((entry) => entry.sessionId === targetSessionId);

    if (targetClient) {
      this.ctx.sendEvent(targetClient, SERVER_EVENTS.LOBBY_KICKED, {
        reason: 'Kicked by party leader.',
        kickedByName,
      });
      void targetClient.leave(KICK_CLOSE_CODE, 'Kicked by party leader');
    } else {
      state.players.delete(targetSessionId);
      void this.ctx.refreshMetadata();
    }

    this.ctx.broadcastSystemMessage(
      `${targetPlayer.name} was kicked from the party.`
    );
  }

  handleLobbyUpdateSettings(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    if (
      state.phase !== 'lobby' ||
      client.sessionId !== state.hostSessionId ||
      typeof payload !== 'object' ||
      payload === null
    ) {
      return;
    }

    const record = payload as Partial<LobbyUpdateSettingsPayload>;
    const currentMap = this.ctx.getActiveMap();
    const nextMap =
      typeof record.mapId === 'string'
        ? (getMapDefinition(record.mapId) ?? currentMap)
        : currentMap;

    const requestedMode = isGameModeId(record.gameMode)
      ? record.gameMode
      : state.gameMode;
    const resolvedMode = nextMap.supportedModes.includes(requestedMode)
      ? requestedMode
      : nextMap.defaultGameMode;

    if (typeof record.gameName === 'string') {
      state.gameName = sanitizeDisplayName(
        record.gameName,
        DEFAULT_GAME_NAME,
        MAX_GAME_NAME_LENGTH
      );
    }

    this.ctx.setActiveMap(nextMap);
    const descriptor = getGameModeDescriptor(resolvedMode);
    this.ctx.setMaxClients(
      Math.min(
        MAP_GAME_LIMITS.hardMaxPlayers,
        descriptor.maxPlayersOverride ?? nextMap.maxPlayers
      )
    );
    state.mapId = nextMap.id;
    state.gameMode = resolvedMode;

    const modeCtx = this.ctx.getModeContext();
    this.ctx.getModeHandler().onMatchEnd?.(modeCtx);
    const nextHandler = createGameModeHandler(resolvedMode);
    this.ctx.setModeHandler(nextHandler);
    this.ctx.syncMapResources();
    nextHandler.onRoomCreate(modeCtx);
    this.ctx.rebuildMapCollision();

    state.players.forEach((player) => {
      const spawn = this.ctx.computePlayerSpawn(player.joinOrder);
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vx = 0;
      player.vz = 0;
    });

    void this.ctx.refreshMetadata();
    this.ctx.broadcastSystemMessage(
      `Match settings updated: ${nextMap.name} (${descriptor.label}).`
    );
  }

  handleLobbyDisband(client: Client): void {
    const state = this.ctx.state;
    if (state.phase !== 'lobby' || client.sessionId !== state.hostSessionId) {
      return;
    }

    const host = state.players.get(client.sessionId);
    const disbandedByName = host?.name ?? 'Party Leader';
    this.ctx.broadcastEvent(SERVER_EVENTS.LOBBY_DISBANDED, { disbandedByName });

    const activeClients = [...this.ctx.getClients()];
    for (const entry of activeClients) {
      void entry.leave(DISBAND_CLOSE_CODE, 'Party disbanded by leader');
    }
    void this.ctx.disconnectRoom();
  }

  handleLobbyEndGame(client: Client): void {
    const state = this.ctx.state;
    if (state.phase !== 'playing' || client.sessionId !== state.hostSessionId) {
      return;
    }

    state.phase = 'lobby';
    this.combat.clearMatchState();
    state.npcs.clear();
    state.structures.clear();
    this.playerSim.clearVerticalVelocities();
    this.building.markDirty(true);

    const modeCtx = this.ctx.getModeContext();
    const modeHandler = this.ctx.getModeHandler();
    modeHandler.onMatchEnd?.(modeCtx);
    this.ctx.syncMapResources();
    modeHandler.onRoomCreate(modeCtx);
    this.ctx.rebuildMapCollision();

    const activeMap = this.ctx.getActiveMap();
    const minRadius = this.ctx.getPlayerSpawnMinRadius();
    state.players.forEach((player, sessionId) => {
      const spawn = computeMapPlayerSpawnPosition(activeMap, player.joinOrder, minRadius);
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vx = 0;
      player.vz = 0;
      player.rotationY = 0;
      player.hp = PLAYER_MAX_HP;
      player.maxHp = PLAYER_MAX_HP;
      player.alive = true;
      player.spectating = false;
      player.ready = false;
      player.action = 'idle';
      this.combat.resetPlayerCombat(sessionId, player.weaponStyle);
    });

    void this.ctx.refreshMetadata();
    this.ctx.broadcastSystemMessage(
      'The party leader ended the match. Returned to game lobby.'
    );
  }

  handleLobbyResetRound(client: Client): void {
    const state = this.ctx.state;
    if (state.phase !== 'playing' || client.sessionId !== state.hostSessionId) {
      return;
    }
    state.roundNumber += 1;
    this.ctx.syncMapResources();
    this.ctx.getModeHandler().onMatchReset(this.ctx.getModeContext());
    this.ctx.rebuildMapCollision();
    this.resetCombatArena();
    this.ctx.getModeHandler().onArenaReady?.(this.ctx.getModeContext());
    this.ctx.broadcastSystemMessage(`Round ${state.roundNumber} has begun!`);
  }

  resetCombatArena(): void {
    const state = this.ctx.state;
    this.combat.clearMatchState();
    this.playerSim.clearVerticalVelocities();
    const activeMap = this.ctx.getActiveMap();
    const minRadius = this.ctx.getPlayerSpawnMinRadius();

    state.players.forEach((player, sessionId) => {
      if (state.phase === 'playing' && !player.hasChosenBuild) {
        player.alive = false;
        return;
      }
      const spawn = computeMapPlayerSpawnPosition(activeMap, player.joinOrder, minRadius);
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vx = 0;
      player.vz = 0;
      player.rotationY = 0;
      player.hp = PLAYER_MAX_HP;
      player.maxHp = PLAYER_MAX_HP;
      player.alive = true;
      player.spectating = false;
      player.action = 'idle';
      const nextWeaponId = sanitizeWeaponForPlayer(player, player.weaponId);
      const nextWeaponDef = resolveWeaponDefinition(nextWeaponId);
      player.weaponId = nextWeaponId;
      player.weaponStyle = nextWeaponDef.style;
      this.combat.resetPlayerCombat(sessionId, nextWeaponDef.style);
    });
  }
}
