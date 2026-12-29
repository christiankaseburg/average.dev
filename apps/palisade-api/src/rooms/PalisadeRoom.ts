import { Room, type Client } from 'colyseus';
import {
  CLIENT_COMMANDS,
  DEFAULT_GAME_NAME,
  DEFAULT_PLAYER_NAME,
  EMPTY_PLAYER_INPUT,
  MAP_GAME_LIMITS,
  MAX_GAME_NAME_LENGTH,
  PLAYER_BOX_CONFIG,
  PLAYER_COLLISION_RADIUS,
  PLAYER_HIT_HEIGHT,
  PLAYER_HIT_RADIUS,
  PLAYER_MAX_HP,
  SERVER_EVENTS,
  SIM_RATE_HZ,
  applyValidatedPlacements,
  assignPlayerColor,
  buildMapColliders,
  buildSpatialBoxGrid,
  buildStructureColliders,
  canInteractWithStructure,
  clampMuzzleOriginToStructures,
  classifyConnectionQuality,
  computeAimDirectionFromYawPitch,
  computeMapPlayerSpawnPosition,
  createCombatSlowdownState,
  createInitialResourceSnapshots,
  createProjectileState,
  getBufferedComboStartDelaySeconds,
  getCombatAttackStep,
  getCoreStructureDefinition,
  getDefaultGameMapDefinition,
  getDefaultProjectileIdForStyle,
  getMapDefinition,
  getNextInteractionState,
  getNpcArchetype,
  getProjectileDefinition,
  isCharacterBuildType,
  isGameModeId,
  isWeaponStyle,
  normalizeYaw,
  resetCombatSlowdownState,
  resolveMeleeAttack,
  sanitizeChatSendPayload,
  sanitizeDisplayName,
  sanitizePlaceStructuresPayload,
  sanitizePlayerInput,
  sanitizeProjectileIdForStyle,
  sanitizeRemoveStructurePayload,
  sanitizeWeaponStyleForBuild,
  stepCombatSlowdown,
  stepPlayerMovement,
  stepProjectileSimulation,
  triggerCombatAttack,
  type ActiveProjectileState,
  type BuildRejectionReason,
  type ChatMessageEventPayload,
  type CircleCollider2D,
  type CombatSlowdownState,
  type CombatantTarget,
  type CreateGameOptions,
  type GameMetadata,
  type JoinGameOptions,
  type LobbyReadyPayload,
  type LobbyTargetPayload,
  type LobbyUpdateSettingsPayload,
  type MapCollisionData,
  type MapDefinition,
  type ObjectInteractPayload,
  type PlayerAttackPayload,
  type PlayerInputPayload,
  type PlayerPongPayload,
  type PlayerProjectilePayload,
  type PlayerWeaponPayload,
  type ProjectileSpawnSocket,
  type RejectedPlacement,
  type ResourceNodeSnapshot,
  type ServerEventName,
  type ServerEventPayloads,
  type SpatialBoxGrid,
  type StructureFootprintRef,
  type StructureSnapshot,
  type Vec3,
  type WeaponStyle,
  type WorldBox,
} from '@average.dev/palisade-shared';
import {
  createGameModeHandler,
  type GameModeContext,
  type GameModeHandler,
  type SpawnNpcParams,
  type SpawnProjectileParams,
  type SpawnStructureParams,
} from '../modes';
import {
  NpcSchema,
  PalisadeState,
  PlayerSchema,
  ProjectileSchema,
  ResourceNodeSchema,
  StructureSchema,
} from './schema/PalisadeState';

const MAX_QUEUED_INPUTS_PER_PLAYER = 8;
const MIN_ATTACK_INTERVAL_MS = 40;
const PING_INTERVAL_MS = 2000;
const PING_STALL_TIMEOUT_MS = 3200;
const KICK_CLOSE_CODE = 4001;
const DISBAND_CLOSE_CODE = 4002;

interface PendingStrike {
  attackerId: string;
  weaponStyle: WeaponStyle;
  comboStep: 1 | 2;
  aimYaw: number;
  aimPitch: number;
  projectileId: string;
  resolveAtMs: number;
}

interface PingTracker {
  seq: number;
  sentAtMs: number;
  awaitingPong: boolean;
  lastPingSentAtMs: number;
}

function describePlacementRejection(rejected: RejectedPlacement): {
  reason: BuildRejectionReason;
  message: string;
} {
  if (rejected.reason === 'unknown_structure') {
    const coreDef = getCoreStructureDefinition(rejected.structureId);
    if (coreDef?.buildableByPlayer === false) {
      return {
        reason: 'disallowed_structure',
        message: `Structure "${rejected.structureId}" cannot be placed by players.`,
      };
    }
    return {
      reason: 'unknown_structure',
      message: `Unknown structure "${rejected.structureId}".`,
    };
  }
  if (rejected.reason === 'out_of_bounds') {
    return {
      reason: 'out_of_bounds',
      message: 'Structure placement is outside map bounds.',
    };
  }
  if (rejected.reason === 'blocked_by_map') {
    return {
      reason: 'blocked_by_map',
      message: 'Cannot build over trees, rocks, or restricted map zones.',
    };
  }
  return {
    reason: 'overlap',
    message: 'Structure placement overlaps an existing structure.',
  };
}

function computeMuzzleOrigin(
  player: PlayerSchema,
  aimYaw: number,
  socket: ProjectileSpawnSocket
): Vec3 {
  const fwdX = Math.sin(aimYaw);
  const fwdZ = Math.cos(aimYaw);
  const rightX = -Math.cos(aimYaw);
  const rightZ = Math.sin(aimYaw);

  let forwardOffset = 0.48;
  let lateralOffset = 0;
  if (socket === 'HandSocket.R') {
    lateralOffset = 0.24;
    forwardOffset = 0.42;
  } else if (socket === 'HandSocket.L') {
    lateralOffset = -0.24;
    forwardOffset = 0.42;
  }

  return {
    x: player.x + fwdX * forwardOffset + rightX * lateralOffset,
    y: player.y + 0.72,
    z: player.z + fwdZ * forwardOffset + rightZ * lateralOffset,
  };
}

function syncProjectileSchema(
  schema: ProjectileSchema,
  active: ActiveProjectileState
): void {
  schema.id = active.id;
  schema.definitionId = active.definitionId;
  schema.ownerId = active.ownerId;
  schema.x = active.x;
  schema.y = active.y;
  schema.z = active.z;
  schema.vx = active.vx;
  schema.vy = active.vy;
  schema.vz = active.vz;
  schema.createdAtMs = active.createdAtMs;
}

export class PalisadeRoom extends Room<{
  state: PalisadeState;
  metadata: GameMetadata;
}> {
  maxClients: number = MAP_GAME_LIMITS.defaultMaxPlayers;
  autoDispose = true;

  private nextJoinOrder = 0;
  private nextStructureSeq = 0;
  private nextNpcSeq = 0;
  private nextChatSeq = 0;
  private nextProjectileSeq = 0;
  private readonly lastInteractionAtMs = new Map<string, number>();
  private metadataKey = '';
  private createdAt = Date.now();
  private simTimeMs = 0;
  private readonly latestPlayerInputs = new Map<string, PlayerInputPayload>();
  private readonly pendingPlayerInputs = new Map<string, PlayerInputPayload[]>();
  private readonly lastAttackAtMs = new Map<string, number>();
  private readonly playerCombatStates = new Map<string, CombatSlowdownState>();
  private readonly playerVerticalVelocities = new Map<string, number>();
  private readonly attackFacingLocks = new Map<string, { yaw: number; untilMs: number }>();
  private readonly latestAimByPlayer = new Map<string, { aimYaw: number; aimPitch: number }>();
  private readonly pendingStrikes: PendingStrike[] = [];
  private activeProjectiles: ActiveProjectileState[] = [];
  private readonly pingTrackers = new Map<string, PingTracker>();
  private cachedStructureColliders: WorldBox[] = [];
  private cachedSolidBoxes: WorldBox[] = [];
  private cachedSolidBoxGrid: SpatialBoxGrid = buildSpatialBoxGrid([]);
  private cachedProjectileBoxes: WorldBox[] = [];
  private cachedProjectileBoxGrid: SpatialBoxGrid = buildSpatialBoxGrid([]);
  private structureCollidersDirty = true;
  private cachedStructureSnapshots: StructureSnapshot[] = [];
  private structureSnapshotsDirty = true;
  private activeMap: MapDefinition = getDefaultGameMapDefinition();
  private mapCollision: MapCollisionData = buildMapColliders(this.activeMap);
  private modeHandler: GameModeHandler = createGameModeHandler(this.activeMap.defaultGameMode);

  onCreate(options: Partial<CreateGameOptions> = {}): void {
    this.createdAt = Date.now();
    this.simTimeMs = 0;
    this.nextJoinOrder = 0;
    this.nextStructureSeq = 0;
    this.nextNpcSeq = 0;
    this.nextChatSeq = 0;
    this.nextProjectileSeq = 0;
    this.cachedStructureColliders = [];
    this.cachedSolidBoxes = [];
    this.cachedSolidBoxGrid = buildSpatialBoxGrid([]);
    this.cachedProjectileBoxes = [];
    this.cachedProjectileBoxGrid = buildSpatialBoxGrid([]);
    this.structureCollidersDirty = true;
    this.cachedStructureSnapshots = [];
    this.structureSnapshotsDirty = true;
    this.clearTransientMaps();

    this.activeMap = getMapDefinition(options.mapId) ?? getDefaultGameMapDefinition();
    const resolvedMode =
      isGameModeId(options.gameMode) &&
      this.activeMap.supportedModes.includes(options.gameMode)
        ? options.gameMode
        : this.activeMap.defaultGameMode;
    this.maxClients = Math.min(MAP_GAME_LIMITS.hardMaxPlayers, this.activeMap.maxPlayers);

    const state = new PalisadeState();
    state.gameName = sanitizeDisplayName(
      options.gameName,
      DEFAULT_GAME_NAME,
      MAX_GAME_NAME_LENGTH
    );
    state.mapId = this.activeMap.id;
    state.gameMode = resolvedMode;
    state.mapSize = this.activeMap.playableSize;
    state.phase = 'lobby';
    state.roundNumber = 1;
    state.createdAt = this.createdAt;
    this.setState(state);

    this.modeHandler = createGameModeHandler(resolvedMode);
    this.modeHandler.onRoomCreate(this.createModeContext());
    this.rebuildMapCollision();

    this.registerCommandHandlers();

    this.setSimulationInterval((deltaMs: number) => {
      this.stepSimulation(deltaMs);
    }, 1000 / SIM_RATE_HZ);

    this.setPatchRate(1000 / SIM_RATE_HZ);
    void this.refreshMetadata();
  }

  onJoin(client: Client, options: Partial<JoinGameOptions> = {}): void {
    const joinOrder = this.nextJoinOrder;
    this.nextJoinOrder += 1;

    const isLobby = this.state.phase === 'lobby';
    const spawn = computeMapPlayerSpawnPosition(
      this.activeMap,
      joinOrder,
      this.getPlayerSpawnMinRadius()
    );
    const player = new PlayerSchema();
    player.sessionId = client.sessionId;
    player.name = sanitizeDisplayName(options.playerName, `${DEFAULT_PLAYER_NAME} ${joinOrder + 1}`);
    player.color = assignPlayerColor(joinOrder);
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.rotationY = 0;
    player.vx = 0;
    player.vz = 0;
    player.action = 'idle';
    player.buildType = 'regular';
    player.weaponStyle = 'unarmed';
    player.selectedProjectileId = getDefaultProjectileIdForStyle('bow');
    player.hp = PLAYER_MAX_HP;
    player.maxHp = PLAYER_MAX_HP;
    player.alive = isLobby;
    player.ready = false;
    player.hasChosenBuild = false;
    player.pingMs = 0;
    player.connectionQuality = 'good';
    player.lastInputSeq = 0;
    player.joinOrder = joinOrder;
    player.connected = true;

    this.state.players.set(client.sessionId, player);
    this.latestPlayerInputs.set(client.sessionId, { ...EMPTY_PLAYER_INPUT });
    this.pendingPlayerInputs.set(client.sessionId, []);
    this.playerCombatStates.set(client.sessionId, createCombatSlowdownState('unarmed'));
    this.initPingForClient(client);

    if (!this.state.hostSessionId) {
      this.state.hostSessionId = client.sessionId;
    }

    void this.refreshMetadata();
    this.broadcastChatEntry({
      kind: 'system',
      text: `${player.name} joined the realm.`,
    });
  }

  async onLeave(client: Client): Promise<void> {
    const leavingPlayer = this.state.players.get(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.latestPlayerInputs.delete(client.sessionId);
    this.pendingPlayerInputs.delete(client.sessionId);
    this.lastAttackAtMs.delete(client.sessionId);
    this.playerCombatStates.delete(client.sessionId);
    this.playerVerticalVelocities.delete(client.sessionId);
    this.attackFacingLocks.delete(client.sessionId);
    this.latestAimByPlayer.delete(client.sessionId);
    this.pingTrackers.delete(client.sessionId);
    this.removePendingStrikesFor(client.sessionId);

    if (this.state.hostSessionId === client.sessionId) {
      const nextHost = this.state.players.values().next().value;
      this.state.hostSessionId = nextHost?.sessionId ?? '';
    }

    if (leavingPlayer && this.state.players.size > 0) {
      this.broadcastChatEntry({
        kind: 'system',
        text: `${leavingPlayer.name} left the realm.`,
      });
    }

    await this.refreshMetadata();

    if (this.state.players.size === 0) {
      await this.disconnect();
    }
  }

  onDispose(): void {
    this.clearTransientMaps();
    this.state.players.clear();
    this.state.structures.clear();
    this.state.resources.clear();
    this.state.projectiles.clear();
    this.state.npcs.clear();
  }

  private clearTransientMaps(): void {
    this.latestPlayerInputs.clear();
    this.pendingPlayerInputs.clear();
    this.lastAttackAtMs.clear();
    this.playerCombatStates.clear();
    this.playerVerticalVelocities.clear();
    this.attackFacingLocks.clear();
    this.playerVerticalVelocities.clear();
    this.latestAimByPlayer.clear();
    this.pendingStrikes.length = 0;
    this.activeProjectiles = [];
    this.pingTrackers.clear();
    this.lastInteractionAtMs.clear();
  }

  private registerCommandHandlers(): void {
    this.onMessage(CLIENT_COMMANDS.PLAYER_INPUT, (client, payload: unknown) => {
      this.enqueuePlayerInput(client.sessionId, payload);
    });
    this.onMessage(CLIENT_COMMANDS.PLAYER_ATTACK, (client, payload: unknown) => {
      this.handlePlayerAttack(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.PLAYER_WEAPON, (client, payload: unknown) => {
      this.handlePlayerWeapon(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.PLAYER_PROJECTILE, (client, payload: unknown) => {
      this.handlePlayerProjectile(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.PLAYER_RESPAWN, (client) => {
      this.handlePlayerRespawn(client);
    });
    this.onMessage(CLIENT_COMMANDS.PLAYER_PONG, (client, payload: unknown) => {
      this.handlePlayerPong(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_READY, (client, payload: unknown) => {
      this.handleLobbyReady(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_START, (client) => {
      this.handleLobbyStart(client);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_TRANSFER_LEADER, (client, payload: unknown) => {
      this.handleLobbyTransferLeader(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_KICK, (client, payload: unknown) => {
      this.handleLobbyKick(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, (client, payload: unknown) => {
      this.handleLobbyUpdateSettings(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_DISBAND, (client) => {
      this.handleLobbyDisband(client);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_END_GAME, (client) => {
      this.handleLobbyEndGame(client);
    });
    this.onMessage(CLIENT_COMMANDS.LOBBY_RESET_ROUND, (client) => {
      this.handleLobbyResetRound(client);
    });
    this.onMessage(CLIENT_COMMANDS.BUILD_PLACE, (client, payload: unknown) => {
      this.handlePlaceStructures(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.BUILD_REMOVE, (client, payload: unknown) => {
      this.handleRemoveStructure(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.OBJECT_INTERACT, (client, payload: unknown) => {
      this.handleObjectInteract(client, payload);
    });
    this.onMessage(CLIENT_COMMANDS.WAVE_START_EARLY, (client) => {
      this.modeHandler.onEarlyStartWave?.(this.createModeContext(), client.sessionId);
    });
    this.onMessage(CLIENT_COMMANDS.CHAT_SEND, (client, payload: unknown) => {
      this.handleChatSend(client, payload);
    });
  }

  private initPingForClient(client: Client): void {
    const now = Date.now();
    this.pingTrackers.set(client.sessionId, {
      seq: 1,
      sentAtMs: now,
      awaitingPong: true,
      lastPingSentAtMs: now,
    });
    this.sendEvent(client, SERVER_EVENTS.PLAYER_PING, { seq: 1 });
  }

  private handlePlayerPong(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    const tracker = this.pingTrackers.get(client.sessionId);
    if (!player || !tracker || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<PlayerPongPayload>;
    if (!tracker.awaitingPong || record.seq !== tracker.seq) {
      return;
    }
    const rttMs = Math.max(0, Math.round(Date.now() - tracker.sentAtMs));
    tracker.awaitingPong = false;
    player.pingMs = Math.min(9999, rttMs);
    player.connectionQuality = classifyConnectionQuality(rttMs, false);
  }

  private updatePingHeartbeats(nowMs: number): void {
    const clientList = this.clients ?? [];
    for (const [sessionId, tracker] of this.pingTrackers.entries()) {
      const player = this.state.players.get(sessionId);
      if (!player) {
        continue;
      }
      if (tracker.awaitingPong && nowMs - tracker.sentAtMs > PING_STALL_TIMEOUT_MS) {
        player.connectionQuality = classifyConnectionQuality(player.pingMs, true);
      }
      if (nowMs - tracker.lastPingSentAtMs < PING_INTERVAL_MS) {
        continue;
      }
      const client = clientList.find((entry) => entry.sessionId === sessionId);
      if (!client) {
        continue;
      }
      tracker.seq += 1;
      tracker.sentAtMs = nowMs;
      tracker.lastPingSentAtMs = nowMs;
      tracker.awaitingPong = true;
      this.sendEvent(client, SERVER_EVENTS.PLAYER_PING, { seq: tracker.seq });
    }
  }

  private sendEvent<K extends ServerEventName>(
    client: Client,
    event: K,
    payload: ServerEventPayloads[K]
  ): void {
    client.send(event, payload);
  }

  private broadcastEvent<K extends ServerEventName>(
    event: K,
    payload: ServerEventPayloads[K]
  ): void {
    this.broadcast(event, payload);
  }

  private broadcastChatEntry(
    entry: Omit<ChatMessageEventPayload, 'id' | 'timestamp'>
  ): void {
    this.nextChatSeq += 1;
    this.broadcastEvent(SERVER_EVENTS.CHAT_MESSAGE, {
      ...entry,
      id: `chat_${this.nextChatSeq}`,
      timestamp: Date.now(),
    });
  }

  private handleLobbyReady(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<LobbyReadyPayload>;
    if (!isCharacterBuildType(record.buildType)) {
      return;
    }

    if (this.state.phase === 'playing' && player.hasChosenBuild) {
      return;
    }

    player.buildType = record.buildType;
    player.hasChosenBuild = true;
    const nextWeapon = sanitizeWeaponStyleForBuild(record.buildType, player.weaponStyle);
    player.weaponStyle = nextWeapon;
    player.selectedProjectileId =
      record.buildType === 'mage'
        ? getDefaultProjectileIdForStyle('mage_hand')
        : getDefaultProjectileIdForStyle('bow');

    const combatState = this.getOrCreateCombatState(client.sessionId, nextWeapon);
    combatState.activeStyle = nextWeapon;
    resetCombatSlowdownState(combatState);

    if (this.state.phase === 'lobby') {
      player.ready = Boolean(record.ready);
      return;
    }

    // Mid-match late joiner spawning after choosing build
    const spawn = computeMapPlayerSpawnPosition(
      this.activeMap,
      player.joinOrder,
      this.getPlayerSpawnMinRadius()
    );
    player.ready = true;
    player.hp = PLAYER_MAX_HP;
    player.maxHp = PLAYER_MAX_HP;
    player.alive = true;
    player.action = 'idle';
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.vx = 0;
    player.vz = 0;
    this.broadcastEvent(SERVER_EVENTS.COMBAT_RESPAWN, {
      sessionId: client.sessionId,
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
    });
  }

  private handleLobbyStart(client: Client): void {
    if (
      this.state.phase !== 'lobby' ||
      client.sessionId !== this.state.hostSessionId ||
      this.state.players.size === 0
    ) {
      return;
    }

    let allReady = true;
    this.state.players.forEach((player) => {
      if (!player.ready) {
        allReady = false;
      }
    });
    if (!allReady) {
      return;
    }

    this.state.phase = 'playing';
    this.modeHandler.onMatchStart(this.createModeContext());
    this.rebuildMapCollision();
    this.resetCombatArena();
    void this.refreshMetadata();
    this.broadcastChatEntry({
      kind: 'system',
      text: 'Match started! Fight!',
    });
  }

  private handleLobbyTransferLeader(client: Client, payload: unknown): void {
    if (client.sessionId !== this.state.hostSessionId) {
      return;
    }
    if (typeof payload !== 'object' || payload === null) {
      return;
    }
    const { targetSessionId } = payload as Partial<LobbyTargetPayload>;
    if (
      typeof targetSessionId !== 'string' ||
      targetSessionId === client.sessionId ||
      !this.state.players.has(targetSessionId)
    ) {
      return;
    }
    const nextHost = this.state.players.get(targetSessionId);
    if (!nextHost) {
      return;
    }
    this.state.hostSessionId = targetSessionId;
    void this.refreshMetadata();
    this.broadcastChatEntry({
      kind: 'system',
      text: `${nextHost.name} is now the party leader.`,
    });
  }

  private handleLobbyKick(client: Client, payload: unknown): void {
    if (client.sessionId !== this.state.hostSessionId) {
      return;
    }
    if (typeof payload !== 'object' || payload === null) {
      return;
    }
    const { targetSessionId } = payload as Partial<LobbyTargetPayload>;
    if (typeof targetSessionId !== 'string' || targetSessionId === client.sessionId) {
      return;
    }
    const targetPlayer = this.state.players.get(targetSessionId);
    if (!targetPlayer) {
      return;
    }
    const hostPlayer = this.state.players.get(client.sessionId);
    const kickedByName = hostPlayer?.name ?? 'Party Leader';
    const targetClient = (this.clients ?? []).find(
      (entry) => entry.sessionId === targetSessionId
    );

    if (targetClient) {
      this.sendEvent(targetClient, SERVER_EVENTS.LOBBY_KICKED, {
        reason: 'Kicked by party leader.',
        kickedByName,
      });
      void targetClient.leave(KICK_CLOSE_CODE, 'Kicked by party leader');
    } else {
      this.state.players.delete(targetSessionId);
      void this.refreshMetadata();
    }

    this.broadcastChatEntry({
      kind: 'system',
      text: `${targetPlayer.name} was kicked from the party.`,
    });
  }

  private handleLobbyUpdateSettings(client: Client, payload: unknown): void {
    if (
      this.state.phase !== 'lobby' ||
      client.sessionId !== this.state.hostSessionId ||
      typeof payload !== 'object' ||
      payload === null
    ) {
      return;
    }

    const record = payload as Partial<LobbyUpdateSettingsPayload>;
    const nextMap =
      typeof record.mapId === 'string'
        ? (getMapDefinition(record.mapId) ?? this.activeMap)
        : this.activeMap;

    const requestedMode = isGameModeId(record.gameMode)
      ? record.gameMode
      : this.state.gameMode;
    const resolvedMode = nextMap.supportedModes.includes(requestedMode)
      ? requestedMode
      : nextMap.defaultGameMode;

    if (typeof record.gameName === 'string') {
      this.state.gameName = sanitizeDisplayName(
        record.gameName,
        DEFAULT_GAME_NAME,
        MAX_GAME_NAME_LENGTH
      );
    }

    this.activeMap = nextMap;
    this.maxClients = Math.min(MAP_GAME_LIMITS.hardMaxPlayers, nextMap.maxPlayers);
    this.state.mapId = nextMap.id;
    this.state.mapSize = nextMap.playableSize;
    this.state.gameMode = resolvedMode;
    this.state.waveNumber = 0;
    this.state.wavePhase = 'idle';
    this.state.waveTimerSeconds = 0;
    this.state.enemiesRemaining = 0;
    this.state.baseHp = 0;
    this.state.baseMaxHp = 0;

    this.modeHandler = createGameModeHandler(resolvedMode);
    this.modeHandler.onRoomCreate(this.createModeContext());
    this.rebuildMapCollision();

    this.state.players.forEach((player) => {
      const spawn = computeMapPlayerSpawnPosition(
        this.activeMap,
        player.joinOrder,
        this.getPlayerSpawnMinRadius()
      );
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vx = 0;
      player.vz = 0;
    });

    void this.refreshMetadata();
    const modeLabel = resolvedMode === 'survivor' ? 'Survivor' : 'Sandbox';
    this.broadcastChatEntry({
      kind: 'system',
      text: `Match settings updated: ${nextMap.name} (${modeLabel}).`,
    });
  }

  private handleLobbyDisband(client: Client): void {
    if (
      this.state.phase !== 'lobby' ||
      client.sessionId !== this.state.hostSessionId
    ) {
      return;
    }

    const host = this.state.players.get(client.sessionId);
    const disbandedByName = host?.name ?? 'Party Leader';
    this.broadcastEvent(SERVER_EVENTS.LOBBY_DISBANDED, { disbandedByName });

    const activeClients = [...(this.clients ?? [])];
    for (const entry of activeClients) {
      void entry.leave(DISBAND_CLOSE_CODE, 'Party disbanded by leader');
    }
    void this.disconnect();
  }

  private handleLobbyEndGame(client: Client): void {
    if (
      this.state.phase !== 'playing' ||
      client.sessionId !== this.state.hostSessionId
    ) {
      return;
    }

    this.state.phase = 'lobby';
    this.pendingStrikes.length = 0;
    this.activeProjectiles = [];
    this.state.projectiles.clear();
    this.attackFacingLocks.clear();
    this.state.npcs.clear();
    this.state.structures.clear();
    this.playerVerticalVelocities.clear();
    this.structureCollidersDirty = true;

    this.state.waveNumber = 0;
    this.state.wavePhase = 'idle';
    this.state.waveTimerSeconds = 0;
    this.state.enemiesRemaining = 0;
    this.state.baseHp = 0;
    this.state.baseMaxHp = 0;

    this.modeHandler.onRoomCreate(this.createModeContext());
    this.rebuildMapCollision();

    this.state.players.forEach((player, sessionId) => {
      const spawn = computeMapPlayerSpawnPosition(
        this.activeMap,
        player.joinOrder,
        this.getPlayerSpawnMinRadius()
      );
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vx = 0;
      player.vz = 0;
      player.rotationY = 0;
      player.hp = PLAYER_MAX_HP;
      player.maxHp = PLAYER_MAX_HP;
      player.alive = true;
      player.ready = false;
      player.action = 'idle';
      const combatState = this.getOrCreateCombatState(sessionId, player.weaponStyle);
      resetCombatSlowdownState(combatState);
    });

    void this.refreshMetadata();
    this.broadcastChatEntry({
      kind: 'system',
      text: 'The party leader ended the match. Returned to game lobby.',
    });
  }

  private handleLobbyResetRound(client: Client): void {
    if (
      this.state.phase !== 'playing' ||
      client.sessionId !== this.state.hostSessionId
    ) {
      return;
    }
    this.state.roundNumber += 1;
    this.modeHandler.onMatchReset(this.createModeContext());
    this.rebuildMapCollision();
    this.resetCombatArena();
    this.broadcastChatEntry({
      kind: 'system',
      text: `Round ${this.state.roundNumber} has begun!`,
    });
  }

  private resetCombatArena(): void {
    this.pendingStrikes.length = 0;
    this.activeProjectiles = [];
    this.state.projectiles.clear();
    this.attackFacingLocks.clear();
    this.playerVerticalVelocities.clear();

    this.state.players.forEach((player, sessionId) => {
      if (this.state.phase === 'playing' && !player.hasChosenBuild) {
        player.alive = false;
        return;
      }
      const spawn = computeMapPlayerSpawnPosition(
        this.activeMap,
        player.joinOrder,
        this.getPlayerSpawnMinRadius()
      );
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vx = 0;
      player.vz = 0;
      player.rotationY = 0;
      player.hp = PLAYER_MAX_HP;
      player.maxHp = PLAYER_MAX_HP;
      player.alive = true;
      player.action = 'idle';
      player.weaponStyle = sanitizeWeaponStyleForBuild(player.buildType, player.weaponStyle);
      const combatState = this.getOrCreateCombatState(sessionId, player.weaponStyle);
      combatState.activeStyle = player.weaponStyle;
      resetCombatSlowdownState(combatState);
    });
  }

  private handlePlayerRespawn(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (
      !player ||
      this.state.phase !== 'playing' ||
      !player.hasChosenBuild ||
      player.alive ||
      player.hp > 0
    ) {
      return;
    }

    const spawn = computeMapPlayerSpawnPosition(
      this.activeMap,
      player.joinOrder,
      this.getPlayerSpawnMinRadius()
    );
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.vx = 0;
    player.vz = 0;
    player.hp = PLAYER_MAX_HP;
    player.alive = true;
    player.action = 'idle';
    const combatState = this.getOrCreateCombatState(client.sessionId, player.weaponStyle);
    resetCombatSlowdownState(combatState);

    this.broadcastEvent(SERVER_EVENTS.COMBAT_RESPAWN, {
      sessionId: client.sessionId,
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
    });
  }

  private handleChatSend(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player) {
      return;
    }
    const sanitized = sanitizeChatSendPayload(payload);
    if (!sanitized) {
      return;
    }
    this.broadcastChatEntry({
      kind: 'player',
      senderName: player.name,
      senderColor: player.color,
      senderSessionId: player.sessionId,
      text: sanitized.text,
    });
  }

  private handlePlayerWeapon(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<PlayerWeaponPayload>;
    if (!isWeaponStyle(record.weaponStyle)) {
      return;
    }
    const validatedStyle = sanitizeWeaponStyleForBuild(
      player.buildType,
      record.weaponStyle
    );
    player.weaponStyle = validatedStyle;
    const defaultProj = getDefaultProjectileIdForStyle(validatedStyle);
    if (defaultProj) {
      player.selectedProjectileId = sanitizeProjectileIdForStyle(
        validatedStyle,
        player.selectedProjectileId
      );
    }
    const combatState = this.getOrCreateCombatState(client.sessionId, validatedStyle);
    combatState.activeStyle = validatedStyle;
    resetCombatSlowdownState(combatState);
  }

  private handlePlayerProjectile(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<PlayerProjectilePayload>;
    const sanitized = sanitizeProjectileIdForStyle(player.weaponStyle, record.projectileId);
    if (sanitized) {
      player.selectedProjectileId = sanitized;
    }
  }

  private handlePlayerAttack(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || this.state.phase !== 'playing' || !player.alive) {
      return;
    }
    const now = Date.now();
    const lastAt = this.lastAttackAtMs.get(client.sessionId) ?? 0;
    if (now - lastAt < MIN_ATTACK_INTERVAL_MS) {
      return;
    }
    this.lastAttackAtMs.set(client.sessionId, now);

    const record =
      typeof payload === 'object' && payload !== null
        ? (payload as Partial<PlayerAttackPayload>)
        : {};
    const weaponStyle = sanitizeWeaponStyleForBuild(
      player.buildType,
      isWeaponStyle(record.weaponStyle) ? record.weaponStyle : player.weaponStyle
    );
    player.weaponStyle = weaponStyle;

    const aimYaw =
      typeof record.aimYaw === 'number' && Number.isFinite(record.aimYaw)
        ? normalizeYaw(record.aimYaw)
        : player.rotationY;
    const aimPitch =
      typeof record.aimPitch === 'number' && Number.isFinite(record.aimPitch)
        ? Math.max(-0.6, Math.min(0.9, record.aimPitch))
        : 0;

    player.rotationY = aimYaw;
    this.latestAimByPlayer.set(client.sessionId, { aimYaw, aimPitch });

    const combatState = this.getOrCreateCombatState(client.sessionId, weaponStyle);
    const triggeredStep = triggerCombatAttack(combatState, weaponStyle, undefined, {
      bufferToleranceProgress: 0.06,
      cooldownToleranceSeconds: 0.055,
    });
    if (triggeredStep === null) {
      return;
    }

    const buffered = triggeredStep === 2 && combatState.bufferedNext;
    const stepSpec = getCombatAttackStep(weaponStyle, triggeredStep);
    const timeScale = stepSpec.timeScale > 0 ? stepSpec.timeScale : 1;
    const comboDelayMs = buffered
      ? getBufferedComboStartDelaySeconds(combatState) * 1000
      : 0;
    const releaseDelayMs =
      comboDelayMs + (stepSpec.delivery.releaseOffsetSeconds / timeScale) * 1000;
    const lockDurationMs = Math.max(
      comboDelayMs + (stepSpec.clipDurationSeconds / timeScale) * stepSpec.moveCancelProgress * 1000,
      releaseDelayMs + 140
    );
    this.attackFacingLocks.set(client.sessionId, {
      yaw: aimYaw,
      untilMs: this.simTimeMs + lockDurationMs,
    });

    const sanitizedProjectileId = sanitizeProjectileIdForStyle(
      weaponStyle,
      record.projectileId ?? player.selectedProjectileId
    );
    if (sanitizedProjectileId) {
      player.selectedProjectileId = sanitizedProjectileId;
    }

    this.pendingStrikes.push({
      attackerId: client.sessionId,
      weaponStyle,
      comboStep: triggeredStep,
      aimYaw,
      aimPitch,
      projectileId: sanitizedProjectileId,
      resolveAtMs: this.simTimeMs + releaseDelayMs,
    });

    this.broadcastEvent(SERVER_EVENTS.PLAYER_ATTACK, {
      sessionId: client.sessionId,
      comboStep: triggeredStep,
      buffered,
      weaponStyle,
      aimYaw,
      timestamp: now,
    });
  }

  private getOrCreateCombatState(
    sessionId: string,
    fallbackStyle: WeaponStyle = 'unarmed'
  ): CombatSlowdownState {
    let state = this.playerCombatStates.get(sessionId);
    if (!state) {
      state = createCombatSlowdownState(fallbackStyle);
      this.playerCombatStates.set(sessionId, state);
    }
    return state;
  }

  private enqueuePlayerInput(sessionId: string, payload: unknown): void {
    if (!this.state.players.has(sessionId)) {
      return;
    }
    const sanitized = sanitizePlayerInput(payload);
    if (sanitized.aimYaw !== undefined) {
      const prev = this.latestAimByPlayer.get(sessionId);
      this.latestAimByPlayer.set(sessionId, {
        aimYaw: sanitized.aimYaw,
        aimPitch: sanitized.aimPitch ?? prev?.aimPitch ?? 0,
      });
    }
    let queue = this.pendingPlayerInputs.get(sessionId);
    if (!queue) {
      queue = [];
      this.pendingPlayerInputs.set(sessionId, queue);
    }
    if (queue.length >= MAX_QUEUED_INPUTS_PER_PLAYER) {
      queue.shift();
    }
    queue.push(sanitized);
  }

  private handlePlaceStructures(client: Client, payload: unknown): void {
    if (!this.state.players.has(client.sessionId)) {
      return;
    }

    const { placements } = sanitizePlaceStructuresPayload(payload);
    if (placements.length === 0) {
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'invalid_payload',
        message: 'No valid placements provided.',
      });
      return;
    }

    const existing: StructureFootprintRef[] = [];
    this.state.structures.forEach((structure) => {
      existing.push({
        structureId: structure.structureId,
        x: structure.x,
        z: structure.z,
        rotationY: structure.rotationY,
      });
    });

    const { accepted, rejected } = applyValidatedPlacements(
      placements,
      existing,
      (id) => {
        const def = getCoreStructureDefinition(id);
        return def && def.buildableByPlayer !== false ? def : undefined;
      },
      this.activeMap.playableSize,
      this.mapCollision.buildBlockerRanges,
      getCoreStructureDefinition
    );

    if (accepted.length === 0 && rejected.length > 0) {
      const firstRejection = rejected[0];
      const { reason, message } = describePlacementRejection(firstRejection);
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason,
        message,
        structureId: firstRejection.structureId,
      });
      return;
    }

    const remainingCapacity = Math.max(
      0,
      MAP_GAME_LIMITS.maxStructuresPerRoom - this.state.structures.size
    );
    if (remainingCapacity === 0 && accepted.length > 0) {
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'structure_limit',
        message: `Room structure limit (${MAP_GAME_LIMITS.maxStructuresPerRoom}) reached.`,
      });
      return;
    }
    const cappedAccepted = accepted.slice(0, remainingCapacity);

    const now = Date.now();
    const modeCtx = this.createModeContext();
    for (const item of cappedAccepted) {
      const def = getCoreStructureDefinition(item.structureId);
      this.nextStructureSeq += 1;
      const schema = new StructureSchema();
      schema.id = `struct_${this.nextStructureSeq}`;
      schema.structureId = item.structureId;
      schema.x = item.x;
      schema.y = 0;
      schema.z = item.z;
      schema.rotationY = item.rotationY;
      schema.ownerSessionId = client.sessionId;
      schema.createdAt = now;
      schema.hp = def?.maxHp ?? 180;
      schema.maxHp = def?.maxHp ?? 180;
      schema.interactionState = def?.interaction?.defaultState ?? '';
      this.state.structures.set(schema.id, schema);
      this.modeHandler.onStructurePlaced?.(modeCtx, schema);
    }
    if (cappedAccepted.length > 0) {
      this.structureCollidersDirty = true;
      this.structureSnapshotsDirty = true;
    }
  }

  private handleObjectInteract(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.alive || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<ObjectInteractPayload>;
    if (typeof record.objectId !== 'string' || record.objectId.trim().length === 0) {
      return;
    }
    const structure = this.state.structures.get(record.objectId.trim());
    if (!structure) {
      return;
    }
    const snapshot = this.toStructureSnapshot(structure);
    const check = canInteractWithStructure(player, snapshot, getCoreStructureDefinition);
    if (!check.allowed) {
      return;
    }
    const now = Date.now();
    const key = `${client.sessionId}:${structure.id}`;
    const last = this.lastInteractionAtMs.get(key) ?? 0;
    if (now - last < check.interaction.cooldownMs) {
      return;
    }
    const nextState = getNextInteractionState(check.interaction.id, check.currentState);
    if (!nextState) {
      return;
    }
    this.lastInteractionAtMs.set(key, now);
    structure.interactionState = nextState;
    this.structureCollidersDirty = true;
    this.structureSnapshotsDirty = true;
    this.broadcastEvent(SERVER_EVENTS.OBJECT_INTERACTED, {
      objectId: structure.id,
      kind: check.interaction.kind,
      interactionState: nextState,
      actorSessionId: client.sessionId,
    });
    this.modeHandler.onStructureInteracted?.(this.createModeContext(), structure);
  }

  private handleRemoveStructure(client: Client, payload: unknown): void {
    if (!this.state.players.has(client.sessionId)) {
      return;
    }

    const sanitized = sanitizeRemoveStructurePayload(payload);
    if (!sanitized) {
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'invalid_payload',
        message: 'Invalid structure removal request.',
      });
      return;
    }

    const structure = this.state.structures.get(sanitized.structureId);
    if (!structure) {
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'not_found',
        message: 'Structure does not exist.',
        structureId: sanitized.structureId,
      });
      return;
    }

    if (getCoreStructureDefinition(structure.structureId)?.isCenterBase) {
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'disallowed_structure',
        message: 'The Medieval Keep cannot be removed.',
        structureId: sanitized.structureId,
      });
      return;
    }

    if (structure.ownerSessionId !== client.sessionId) {
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'not_owner',
        message: 'Only the creator can remove this structure.',
        structureId: sanitized.structureId,
      });
      return;
    }

    this.state.structures.delete(sanitized.structureId);
    this.structureCollidersDirty = true;
    this.structureSnapshotsDirty = true;
    this.modeHandler.onStructureRemoved?.(this.createModeContext(), structure);
  }

  private ensureStructureCollidersFresh(): void {
    if (!this.structureCollidersDirty) {
      return;
    }
    this.cachedStructureColliders = buildStructureColliders(
      this.collectStructureSnapshots(),
      getCoreStructureDefinition
    );
    this.cachedSolidBoxes =
      this.mapCollision.movementBoxes.length > 0
        ? [...this.cachedStructureColliders, ...this.mapCollision.movementBoxes]
        : this.cachedStructureColliders;
    this.cachedSolidBoxGrid = buildSpatialBoxGrid(this.cachedSolidBoxes);
    this.cachedProjectileBoxes =
      this.mapCollision.projectileBoxes.length > 0
        ? [...this.cachedStructureColliders, ...this.mapCollision.projectileBoxes]
        : this.cachedStructureColliders;
    this.cachedProjectileBoxGrid = buildSpatialBoxGrid(this.cachedProjectileBoxes);
    this.structureCollidersDirty = false;
  }

  private getStructureColliders(): readonly WorldBox[] {
    this.ensureStructureCollidersFresh();
    return this.cachedStructureColliders;
  }

  private getSolidBoxGrid(): SpatialBoxGrid {
    this.ensureStructureCollidersFresh();
    return this.cachedSolidBoxGrid;
  }

  private getProjectileBoxes(): readonly WorldBox[] {
    this.ensureStructureCollidersFresh();
    return this.cachedProjectileBoxes;
  }

  private getProjectileBoxGrid(): SpatialBoxGrid {
    this.ensureStructureCollidersFresh();
    return this.cachedProjectileBoxGrid;
  }

  private collectOtherAlivePlayerColliders(excludeSessionId: string): CircleCollider2D[] {
    const out: CircleCollider2D[] = [];
    this.state.players.forEach((other, id) => {
      if (id === excludeSessionId || !other.alive) {
        return;
      }
      out.push({
        id,
        x: other.x,
        z: other.z,
        radius: PLAYER_COLLISION_RADIUS,
      });
    });
    this.state.npcs.forEach((npc) => {
      if (!npc.alive || npc.role === 'defender') {
        return;
      }
      const arch = getNpcArchetype(npc.archetypeId);
      out.push({
        id: npc.id,
        x: npc.x,
        z: npc.z,
        radius: arch?.collisionRadius ?? 0.42,
      });
    });
    return out;
  }

  private removePendingStrikesFor(sessionId: string): void {
    for (let i = this.pendingStrikes.length - 1; i >= 0; i -= 1) {
      if (this.pendingStrikes[i].attackerId === sessionId) {
        this.pendingStrikes.splice(i, 1);
      }
    }
  }

  private toStructureSnapshot(s: StructureSchema): StructureSnapshot {
    return {
      id: s.id,
      structureId: s.structureId,
      x: s.x,
      y: s.y,
      z: s.z,
      rotationY: s.rotationY,
      ownerSessionId: s.ownerSessionId,
      createdAt: s.createdAt,
      hp: s.hp,
      maxHp: s.maxHp,
      interactionState: s.interactionState,
    };
  }

  private collectStructureSnapshots(): StructureSnapshot[] {
    if (!this.structureSnapshotsDirty) {
      return this.cachedStructureSnapshots;
    }
    const out: StructureSnapshot[] = [];
    this.state.structures.forEach((s) => {
      out.push(this.toStructureSnapshot(s));
    });
    this.cachedStructureSnapshots = out;
    this.structureSnapshotsDirty = false;
    return out;
  }

  private collectHostileNpcTargets(): CombatantTarget[] {
    const out: CombatantTarget[] = [];
    this.state.npcs.forEach((npc) => {
      if (!npc.alive || npc.role === 'defender') {
        return;
      }
      const arch = getNpcArchetype(npc.archetypeId);
      out.push({
        id: npc.id,
        kind: 'npc',
        x: npc.x,
        y: npc.y,
        z: npc.z,
        radius: arch?.hitRadius ?? 0.52,
        height: arch?.hitHeight ?? 1.7,
        alive: npc.alive,
      });
    });
    return out;
  }

  private collectCombatantTargets(): CombatantTarget[] {
    const out: CombatantTarget[] = this.collectHostileNpcTargets();
    if (this.state.gameMode === 'survivor') {
      // Friendly fire disabled in cooperative Survivor wave defense.
      return out;
    }
    this.state.players.forEach((p) => {
      out.push({
        id: p.sessionId,
        kind: 'player',
        x: p.x,
        y: p.y,
        z: p.z,
        radius: PLAYER_HIT_RADIUS,
        height: PLAYER_HIT_HEIGHT,
        alive: p.alive,
      });
    });
    return out;
  }

  private applyDamageToTarget(params: {
    attackerId: string;
    targetId: string;
    damage: number;
    hitX: number;
    hitY: number;
    hitZ: number;
    projectileDefinitionId?: string;
    weaponStyle?: WeaponStyle;
  }): void {
    const roundedDamage = Math.max(1, Math.round(params.damage));
    const npcVictim = this.state.npcs.get(params.targetId);
    if (npcVictim) {
      if (!npcVictim.alive || npcVictim.role === 'defender') {
        return;
      }
      const nextHp = Math.max(0, npcVictim.hp - roundedDamage);
      npcVictim.hp = nextHp;
      const eliminated = nextHp === 0;

      this.broadcastEvent(SERVER_EVENTS.COMBAT_HIT, {
        attackerId: params.attackerId,
        targetId: npcVictim.id,
        targetKind: 'npc',
        damage: roundedDamage,
        remainingHp: nextHp,
        maxHp: npcVictim.maxHp,
        eliminated,
        hitX: params.hitX,
        hitY: params.hitY,
        hitZ: params.hitZ,
        projectileDefinitionId: params.projectileDefinitionId,
        weaponStyle: params.weaponStyle,
      });

      if (!eliminated) {
        return;
      }
      npcVictim.alive = false;
      npcVictim.action = 'downed';
      const attackerName =
        this.state.players.get(params.attackerId)?.name ??
        this.state.npcs.get(params.attackerId)?.name ??
        'Defenders';
      this.broadcastEvent(SERVER_EVENTS.COMBAT_ELIMINATED, {
        targetId: npcVictim.id,
        attackerId: params.attackerId,
        targetName: npcVictim.name,
        attackerName,
      });
      this.modeHandler.onNpcKilled?.(
        this.createModeContext(),
        npcVictim.id,
        params.attackerId
      );
      return;
    }

    const victim = this.state.players.get(params.targetId);
    if (!victim || !victim.alive) {
      return;
    }
    const nextHp = Math.max(0, victim.hp - roundedDamage);
    victim.hp = nextHp;
    const eliminated = nextHp === 0;

    this.broadcastEvent(SERVER_EVENTS.COMBAT_HIT, {
      attackerId: params.attackerId,
      targetId: params.targetId,
      targetKind: 'player',
      damage: roundedDamage,
      remainingHp: nextHp,
      maxHp: victim.maxHp,
      eliminated,
      hitX: params.hitX,
      hitY: params.hitY,
      hitZ: params.hitZ,
      projectileDefinitionId: params.projectileDefinitionId,
      weaponStyle: params.weaponStyle,
    });

    if (!eliminated) {
      return;
    }

    victim.alive = false;
    victim.action = 'downed';
    victim.vx = 0;
    victim.vz = 0;
    this.removePendingStrikesFor(victim.sessionId);
    const combatState = this.getOrCreateCombatState(victim.sessionId, victim.weaponStyle);
    resetCombatSlowdownState(combatState);

    const attacker = this.state.players.get(params.attackerId);
    const npcAttacker = this.state.npcs.get(params.attackerId);
    const attackerName = attacker?.name ?? npcAttacker?.name ?? 'Unknown';
    this.broadcastEvent(SERVER_EVENTS.COMBAT_ELIMINATED, {
      targetId: victim.sessionId,
      attackerId: params.attackerId,
      targetName: victim.name,
      attackerName,
    });
    this.broadcastChatEntry({
      kind: 'system',
      text: `${attackerName} downed ${victim.name}!`,
    });
  }

  private processPendingStrikes(
    nowMs: number,
    structures: readonly StructureSnapshot[],
    targets: readonly CombatantTarget[]
  ): void {
    for (let i = this.pendingStrikes.length - 1; i >= 0; i -= 1) {
      const strike = this.pendingStrikes[i];
      if (strike.resolveAtMs > nowMs) {
        continue;
      }
      this.pendingStrikes.splice(i, 1);

      const attacker = this.state.players.get(strike.attackerId);
      if (!attacker || !attacker.alive) {
        continue;
      }
      const liveAim = this.latestAimByPlayer.get(strike.attackerId);
      const releaseYaw = liveAim?.aimYaw ?? strike.aimYaw;
      const releasePitch = liveAim?.aimPitch ?? strike.aimPitch;
      attacker.rotationY = releaseYaw;

      const stepSpec = getCombatAttackStep(strike.weaponStyle, strike.comboStep);
      if (stepSpec.delivery.kind === 'melee') {
        const hits = resolveMeleeAttack(
          {
            id: attacker.sessionId,
            x: attacker.x,
            y: attacker.y,
            z: attacker.z,
            aimYaw: releaseYaw,
          },
          stepSpec.delivery,
          targets,
          structures,
          this.mapCollision.projectileBoxes
        );
        for (const hit of hits) {
          this.applyDamageToTarget({
            attackerId: attacker.sessionId,
            targetId: hit.targetId,
            damage: hit.damage,
            hitX: hit.hitPosition.x,
            hitY: hit.hitPosition.y,
            hitZ: hit.hitPosition.z,
            weaponStyle: strike.weaponStyle,
          });
        }
        continue;
      }

      const def =
        getProjectileDefinition(strike.projectileId) ??
        getProjectileDefinition(stepSpec.delivery.defaultProjectileId);
      if (!def) {
        continue;
      }
      this.nextProjectileSeq += 1;
      const projId = `proj_${this.nextProjectileSeq}`;
      const rawOrigin = computeMuzzleOrigin(
        attacker,
        releaseYaw,
        stepSpec.delivery.spawnSocket
      );
      const origin = clampMuzzleOriginToStructures(
        { x: attacker.x, y: rawOrigin.y, z: attacker.z },
        rawOrigin,
        this.getProjectileBoxes()
      );
      const direction = computeAimDirectionFromYawPitch(releaseYaw, releasePitch);
      const state = createProjectileState({
        id: projId,
        ownerId: attacker.sessionId,
        origin,
        direction,
        definition: def,
        createdAtMs: nowMs,
      });
      this.activeProjectiles.push(state);
      const schema = new ProjectileSchema();
      syncProjectileSchema(schema, state);
      this.state.projectiles.set(projId, schema);
    }
  }

  private stepSimulation(deltaMs: number): void {
    const dtSeconds = Math.min(Math.max(deltaMs / 1000, 0), 0.1);
    if (dtSeconds <= 0) {
      return;
    }

    const nowMs = this.simTimeMs + deltaMs;
    this.simTimeMs = nowMs;
    this.updatePingHeartbeats(Date.now());

    if (this.state.phase !== 'playing') {
      return;
    }

    this.modeHandler.step(this.createModeContext(), dtSeconds, nowMs);
    const structureColliders = this.getStructureColliders();
    this.state.players.forEach((player, sessionId) => {
      this.simulatePlayer(player, sessionId, dtSeconds, nowMs, structureColliders);
    });

    if (this.pendingStrikes.length === 0 && this.activeProjectiles.length === 0) {
      return;
    }

    const structures = this.collectStructureSnapshots();
    const targets = this.collectCombatantTargets();
    this.processPendingStrikes(nowMs, structures, targets);

    if (this.activeProjectiles.length === 0) {
      return;
    }

    const defenderProjectiles: ActiveProjectileState[] = [];
    const standardProjectiles: ActiveProjectileState[] = [];
    for (const proj of this.activeProjectiles) {
      if (this.state.npcs.get(proj.ownerId)?.role === 'defender') {
        defenderProjectiles.push(proj);
      } else {
        standardProjectiles.push(proj);
      }
    }

    const nextActive: ActiveProjectileState[] = [];
    const removedIds: string[] = [];
    const targetImpacts: Array<{
      ownerId: string;
      targetId: string;
      damage: number;
      hitPosition: Vec3;
      definitionId: string;
    }> = [];

    if (standardProjectiles.length > 0) {
      const stdResult = stepProjectileSimulation(
        standardProjectiles,
        structures,
        targets,
        dtSeconds,
        this.mapCollision.projectileBoxes,
        this.getProjectileBoxes(),
        this.getProjectileBoxGrid()
      );
      nextActive.push(...stdResult.active);
      removedIds.push(...stdResult.removedIds);
      targetImpacts.push(...stdResult.targetImpacts);
    }

    if (defenderProjectiles.length > 0) {
      const defTargets = this.collectHostileNpcTargets();
      const defResult = stepProjectileSimulation(
        defenderProjectiles,
        structures,
        defTargets,
        dtSeconds,
        this.mapCollision.projectileBoxes,
        this.getProjectileBoxes(),
        this.getProjectileBoxGrid()
      );
      nextActive.push(...defResult.active);
      removedIds.push(...defResult.removedIds);
      targetImpacts.push(...defResult.targetImpacts);
    }

    this.activeProjectiles = nextActive;

    for (const removedId of removedIds) {
      this.state.projectiles.delete(removedId);
    }
    for (const active of nextActive) {
      const schema = this.state.projectiles.get(active.id);
      if (schema) {
        syncProjectileSchema(schema, active);
      }
    }
    for (const impact of targetImpacts) {
      this.applyDamageToTarget({
        attackerId: impact.ownerId,
        targetId: impact.targetId,
        damage: impact.damage,
        hitX: impact.hitPosition.x,
        hitY: impact.hitPosition.y,
        hitZ: impact.hitPosition.z,
        projectileDefinitionId: impact.definitionId,
      });
    }
  }

  private simulatePlayer(
    player: PlayerSchema,
    sessionId: string,
    dtSeconds: number,
    nowMs: number,
    structureColliders: readonly WorldBox[]
  ): void {
    const queue = this.pendingPlayerInputs.get(sessionId);
    if (!player.alive) {
      player.vx = 0;
      player.vz = 0;
      player.y = PLAYER_BOX_CONFIG.yOffset;
      this.playerVerticalVelocities.delete(sessionId);
      if (queue) {
        queue.length = 0;
      }
      return;
    }

    const combatState = this.getOrCreateCombatState(sessionId, player.weaponStyle);
    const actorColliders = this.collectOtherAlivePlayerColliders(sessionId);
    const lock = this.attackFacingLocks.get(sessionId);
    const liveAim = this.latestAimByPlayer.get(sessionId);
    let lockYaw: number | undefined;
    if (lock && lock.untilMs > nowMs) {
      if (liveAim) {
        lock.yaw = liveAim.aimYaw;
      }
      lockYaw = lock.yaw;
    } else if (lock && lock.untilMs <= nowMs) {
      this.attackFacingLocks.delete(sessionId);
    }

    const motion = {
      x: player.x,
      y: player.y,
      z: player.z,
      rotationY: player.rotationY,
      vx: player.vx,
      vz: player.vz,
      verticalVelocity: this.playerVerticalVelocities.get(sessionId) ?? 0,
      action: player.action,
    };

    const solidBoxGrid = this.getSolidBoxGrid();
    if (!queue || queue.length === 0) {
      const latest = this.latestPlayerInputs.get(sessionId) ?? EMPTY_PLAYER_INPUT;
      const moveSpeedMultiplier = stepCombatSlowdown(combatState, dtSeconds);
      stepPlayerMovement(motion, latest, dtSeconds, {
        moveSpeedMultiplier,
        mapSize: this.activeMap.playableSize,
        structureColliders,
        mapBoxes: this.mapCollision.movementBoxes,
        solidBoxGrid,
        mapCircles: this.mapCollision.movementCircles,
        actorColliders,
      });
      player.x = motion.x;
      player.y = motion.y;
      player.z = motion.z;
      player.vx = motion.vx;
      player.vz = motion.vz;
      player.action = motion.action;
      player.rotationY = lockYaw !== undefined ? lockYaw : motion.rotationY;
      this.playerVerticalVelocities.set(sessionId, motion.verticalVelocity);
      if (typeof latest.seq === 'number' && latest.seq > player.lastInputSeq) {
        player.lastInputSeq = latest.seq;
      }
      return;
    }

    const subDt = dtSeconds / queue.length;
    for (const input of queue) {
      const moveSpeedMultiplier = stepCombatSlowdown(combatState, subDt);
      stepPlayerMovement(motion, input, subDt, {
        moveSpeedMultiplier,
        mapSize: this.activeMap.playableSize,
        structureColliders,
        mapBoxes: this.mapCollision.movementBoxes,
        solidBoxGrid,
        mapCircles: this.mapCollision.movementCircles,
        actorColliders,
      });
      if (lockYaw !== undefined) {
        motion.rotationY = lockYaw;
      }
      if (typeof input.seq === 'number' && input.seq > player.lastInputSeq) {
        player.lastInputSeq = input.seq;
      }
      this.latestPlayerInputs.set(sessionId, { ...input, jump: false });
    }
    player.x = motion.x;
    player.y = motion.y;
    player.z = motion.z;
    player.vx = motion.vx;
    player.vz = motion.vz;
    player.action = motion.action;
    player.rotationY = motion.rotationY;
    this.playerVerticalVelocities.set(sessionId, motion.verticalVelocity);
    queue.length = 0;
  }

  private getPlayerSpawnMinRadius(): number {
    return this.modeHandler.getPlayerSpawnMinRadius?.() ?? 0;
  }

  private createModeContext(): GameModeContext {
    return {
      state: this.state,
      map: this.activeMap,
      syncMapResources: () => this.syncMapResources(),
      broadcastSystemMessage: (text: string) =>
        this.broadcastChatEntry({ kind: 'system', text }),
      broadcastEvent: (event, payload) => this.broadcastEvent(event, payload),
      spawnStructure: (params: SpawnStructureParams) => {
        const def = getCoreStructureDefinition(params.structureId);
        if (!def) {
          return null;
        }
        this.nextStructureSeq += 1;
        const schema = new StructureSchema();
        schema.id = `struct_${this.nextStructureSeq}`;
        schema.structureId = params.structureId;
        schema.x = params.x;
        schema.y = 0;
        schema.z = params.z;
        schema.rotationY = params.rotationY ?? 0;
        schema.ownerSessionId = params.ownerSessionId ?? 'system';
        schema.createdAt = Date.now();
        schema.hp = def.maxHp;
        schema.maxHp = def.maxHp;
        schema.interactionState = def.interaction?.defaultState ?? '';
        this.state.structures.set(schema.id, schema);
        this.structureCollidersDirty = true;
        this.structureSnapshotsDirty = true;
        return schema;
      },
      damageStructure: (structureId: string, damage: number, attackerId: string) => {
        const struct = this.state.structures.get(structureId);
        if (!struct) {
          return false;
        }
        const dmg = Math.max(1, Math.round(damage));
        const nextHp = Math.max(0, struct.hp - dmg);
        struct.hp = nextHp;
        this.structureSnapshotsDirty = true;
        const def = getCoreStructureDefinition(struct.structureId);
        this.broadcastEvent(SERVER_EVENTS.STRUCTURE_HIT, {
          structureId: struct.id,
          attackerId,
          damage: dmg,
          remainingHp: nextHp,
          maxHp: struct.maxHp,
          x: struct.x,
          y: 1.0,
          z: struct.z,
        });
        if (nextHp <= 0) {
          this.state.structures.delete(structureId);
          this.structureCollidersDirty = true;
          this.structureSnapshotsDirty = true;
          this.broadcastEvent(SERVER_EVENTS.STRUCTURE_DESTROYED, {
            structureId: struct.id,
            structureTypeId: struct.structureId,
            x: struct.x,
            y: 0,
            z: struct.z,
            isCenterBase: Boolean(def?.isCenterBase),
          });
          this.modeHandler.onStructureRemoved?.(this.createModeContext(), struct);
          return true;
        }
        return false;
      },
      spawnNpc: (params: SpawnNpcParams) => {
        const arch = getNpcArchetype(params.archetypeId);
        if (!arch) {
          return null;
        }
        this.nextNpcSeq += 1;
        const schema = new NpcSchema();
        schema.id = `npc_${this.nextNpcSeq}`;
        schema.name = params.name ?? arch.name;
        schema.kind = arch.role === 'dummy' ? 'training_dummy' : 'npc';
        schema.archetypeId = arch.id;
        schema.role = arch.role;
        schema.action = 'idle';
        schema.targetId = '';
        schema.isBoss = arch.role === 'boss';
        schema.x = params.x;
        schema.y = params.y ?? 0.5;
        schema.z = params.z;
        schema.rotationY = params.rotationY ?? 0;
        schema.hp = arch.maxHp;
        schema.maxHp = arch.maxHp;
        schema.alive = true;
        this.state.npcs.set(schema.id, schema);
        return schema;
      },
      removeNpc: (npcId: string) => {
        this.state.npcs.delete(npcId);
      },
      spawnProjectile: (params: SpawnProjectileParams) => {
        const def = getProjectileDefinition(params.definitionId);
        if (!def) {
          return;
        }
        this.nextProjectileSeq += 1;
        const projId = `proj_${this.nextProjectileSeq}`;
        const state = createProjectileState({
          id: projId,
          ownerId: params.ownerId,
          origin: params.origin,
          direction: params.direction,
          definition: def,
          createdAtMs: this.simTimeMs,
          overrides:
            params.damageOverride !== undefined
              ? { baseDamage: params.damageOverride }
              : undefined,
        });
        this.activeProjectiles.push(state);
        const schema = new ProjectileSchema();
        syncProjectileSchema(schema, state);
        this.state.projectiles.set(projId, schema);
      },
      damagePlayer: (targetSessionId, damage, attackerId, hitPos) => {
        this.applyDamageToTarget({
          attackerId,
          targetId: targetSessionId,
          damage,
          hitX: hitPos.x,
          hitY: hitPos.y,
          hitZ: hitPos.z,
        });
      },
      getStructureColliders: () => this.getStructureColliders(),
      getSolidBoxGrid: () => this.getSolidBoxGrid(),
      getMapCollision: () => this.mapCollision,
      collectStructureSnapshots: () => this.collectStructureSnapshots(),
    };
  }

  private syncMapResources(): void {
    this.state.resources.clear();
    for (const node of createInitialResourceSnapshots(this.activeMap)) {
      const schema = new ResourceNodeSchema();
      schema.id = node.id;
      schema.resourceType = node.resourceType;
      schema.objectId = node.objectId;
      schema.x = node.x;
      schema.z = node.z;
      schema.rotationY = node.rotationY;
      schema.scale = node.scale;
      schema.remaining = node.remaining;
      schema.maxAmount = node.maxAmount;
      this.state.resources.set(schema.id, schema);
    }
  }

  private collectResourceSnapshots(): ResourceNodeSnapshot[] {
    const out: ResourceNodeSnapshot[] = [];
    this.state.resources.forEach((r) => {
      out.push({
        id: r.id,
        resourceType: r.resourceType,
        objectId: r.objectId,
        x: r.x,
        z: r.z,
        rotationY: r.rotationY,
        scale: r.scale,
        remaining: r.remaining,
        maxAmount: r.maxAmount,
      });
    });
    return out;
  }

  private rebuildMapCollision(): void {
    this.mapCollision = buildMapColliders(this.activeMap, this.collectResourceSnapshots());
    this.structureCollidersDirty = true;
  }

  private refreshMetadata(): Promise<void> | void {
    const host = this.state.players.get(this.state.hostSessionId);
    const metadata: GameMetadata = {
      gameName: this.state.gameName,
      hostName: host?.name ?? '',
      playerCount: this.state.players.size,
      maxPlayers: this.maxClients,
      phase: this.state.phase,
      mapId: this.state.mapId,
      gameMode: this.state.gameMode,
      createdAt: this.createdAt,
    };

    const nextKey = JSON.stringify(metadata);
    if (nextKey === this.metadataKey) {
      return;
    }
    this.metadataKey = nextKey;
    return this.setMetadata(metadata);
  }
}
