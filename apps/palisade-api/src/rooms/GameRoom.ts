import { Room, type Client } from 'colyseus';
import {
  CLIENT_COMMANDS,
  DEFAULT_GAME_NAME,
  DEFAULT_PLAYER_NAME,
  MAP_GAME_LIMITS,
  MAX_GAME_NAME_LENGTH,
  PLAYER_MAX_HP,
  SERVER_EVENTS,
  SIM_RATE_HZ,
  WorldCollisionIndex,
  assignPlayerColor,
  computeMapPlayerSpawnPosition,
  createInitialResourceSnapshots,
  getCoreStructureDefinition,
  getDefaultGameMapDefinition,
  getGameModeDescriptor,
  getMapDefinition,
  getNpcArchetype,
  isGameModeId,
  sanitizeDisplayName,
  type CreateGameOptions,
  type GameMetadata,
  type JoinGameOptions,
  type MapDefinition,
  type ResourceNodeSnapshot,
  type ServerEventName,
  type ServerEventPayloads,
  type Vec3,
} from '@average.dev/palisade-shared';
import { loadConfig } from '../config/env';
import {
  createGameModeHandler,
  type GameModeContext,
  type GameModeHandler,
  type SpawnNpcParams,
} from '../modes';
import {
  TickProfiler,
  logger,
  registerRoomMetricsSource,
  unregisterRoomMetricsSource,
} from '../observability';
import { BuildingController } from './controllers/BuildingController';
import { ChatService } from './controllers/ChatService';
import { CombatController } from './controllers/CombatController';
import { InteractionController } from './controllers/InteractionController';
import { PingService } from './controllers/PingService';
import { PlayerSimulationController } from './controllers/PlayerSimulationController';
import { RoomLobbyController } from './controllers/RoomLobbyController';
import { applyBuildToPlayerSchema } from './controllers/applyPlayerBuild';
import { registerCommand, type RoomRuntimeContext } from './controllers/types';
import {
  GameState,
  NpcSchema,
  PlayerSchema,
  ResourceNodeSchema,
} from './schema/GameState';

/**
 * Authoritative multiplayer game room orchestrating lifecycle, mode hooks,
 * and focused domain controllers on a fixed 20 Hz simulation loop.
 */
export class GameRoom extends Room<{
  state: GameState;
  metadata: GameMetadata;
}> {
  maxClients: number = MAP_GAME_LIMITS.defaultMaxPlayers;
  autoDispose = true;

  private nextJoinOrder = 0;
  private nextNpcSeq = 0;
  private metadataKey = '';
  private createdAt = Date.now();
  private simTimeMs = 0;
  private activeMap: MapDefinition = getDefaultGameMapDefinition();
  private readonly collisionIndex = new WorldCollisionIndex(
    this.activeMap,
    undefined,
    getCoreStructureDefinition
  );
  private modeHandler: GameModeHandler = createGameModeHandler(this.activeMap.defaultGameMode);
  private readonly tickProfiler = new TickProfiler({
    slowTickThresholdMs: loadConfig().telemetry.slowTickThresholdMs,
  });
  private metricsRoomKey = '';

  private readonly runtime: RoomRuntimeContext;
  private readonly modeContext: GameModeContext;
  private readonly chatService: ChatService;
  private readonly pingService: PingService;
  private readonly buildingController: BuildingController;
  private readonly interactionController: InteractionController;
  private readonly combatController: CombatController;
  private readonly playerSimController: PlayerSimulationController;
  private readonly lobbyController: RoomLobbyController;

  constructor() {
    super();

    const getState = (): GameState => this.state;
    const getActiveMap = (): MapDefinition => this.activeMap;
    this.runtime = {
      get state(): GameState {
        return getState();
      },
      getClients: () => this.clients ?? [],
      getActiveMap: () => this.activeMap,
      setActiveMap: (map) => {
        this.activeMap = map;
      },
      setMaxClients: (count) => {
        this.maxClients = count;
      },
      getModeHandler: () => this.modeHandler,
      setModeHandler: (handler) => {
        this.modeHandler = handler;
      },
      getModeContext: () => this.modeContext,
      getCollisionIndex: () => this.collisionIndex,
      getSimTimeMs: () => this.simTimeMs,
      sendEvent: (client, event, payload) => this.sendEvent(client, event, payload),
      broadcastEvent: (event, payload) => this.broadcastEvent(event, payload),
      broadcastSystemMessage: (text) => this.chatService.broadcastSystemMessage(text),
      refreshMetadata: () => this.refreshMetadata(),
      disconnectRoom: () => this.disconnect(),
      rebuildMapCollision: () => this.rebuildMapCollision(),
      syncMapResources: () => this.syncMapResources(),
      computePlayerSpawn: (joinOrder) => this.computePlayerSpawn(joinOrder),
      getPlayerSpawnMinRadius: () => this.getPlayerSpawnMinRadius(),
    };

    this.chatService = new ChatService(this.runtime);
    this.pingService = new PingService(this.runtime);
    this.buildingController = new BuildingController(this.runtime);
    this.interactionController = new InteractionController(
      this.runtime,
      this.buildingController
    );
    this.combatController = new CombatController(this.runtime, this.buildingController);
    this.playerSimController = new PlayerSimulationController(
      this.runtime,
      this.combatController
    );
    this.combatController.setKnockbackHandler((sessionId, vx, vz) => {
      this.playerSimController.applyKnockback(sessionId, vx, vz);
    });
    this.lobbyController = new RoomLobbyController(
      this.runtime,
      this.combatController,
      this.playerSimController,
      this.buildingController
    );

    // Allocated once per room with live getters to eliminate per-tick closure churn.
    this.modeContext = {
      get state(): GameState {
        return getState();
      },
      get map(): MapDefinition {
        return getActiveMap();
      },
      syncMapResources: () => this.syncMapResources(),
      broadcastSystemMessage: (text) => this.chatService.broadcastSystemMessage(text),
      broadcastEvent: (event, payload) => this.broadcastEvent(event, payload),
      spawnStructure: (params) => this.buildingController.spawnStructure(params),
      damageStructure: (structureId, damage, attackerId) =>
        this.buildingController.damageStructure(structureId, damage, attackerId),
      spawnNpc: (params) => this.spawnNpc(params),
      removeNpc: (npcId) => {
        this.state.npcs.delete(npcId);
      },
      spawnProjectile: (params) => this.combatController.spawnModeProjectile(params),
      damagePlayer: (targetSessionId, damage, attackerId, hitPos) => {
        this.combatController.applyDamageToTarget({
          attackerId,
          targetId: targetSessionId,
          damage,
          hitX: hitPos.x,
          hitY: hitPos.y,
          hitZ: hitPos.z,
        });
      },
      resetFighterForBout: (sessionId, spawn, rotationY) => {
        const player = this.state.players.get(sessionId);
        if (!player) {
          return;
        }
        player.x = spawn.x;
        player.y = spawn.y;
        player.z = spawn.z;
        player.rotationY = rotationY;
        player.vx = 0;
        player.vz = 0;
        player.hp = player.maxHp;
        player.alive = true;
        player.spectating = false;
        player.action = 'idle';
        this.playerSimController.clearPlayerPhysics(sessionId);
        this.combatController.resetPlayerCombat(sessionId, player.weaponStyle);
        this.broadcastEvent(SERVER_EVENTS.COMBAT_RESPAWN, {
          sessionId,
          x: spawn.x,
          y: spawn.y,
          z: spawn.z,
        });
      },
      setPlayerSpectating: (sessionId, spectating) => {
        const player = this.state.players.get(sessionId);
        if (!player) {
          return;
        }
        player.spectating = spectating;
        if (spectating) {
          player.vx = 0;
          player.vz = 0;
          player.action = 'idle';
          this.playerSimController.clearPlayerPhysics(sessionId);
          this.combatController.clearPendingStrikesFor(sessionId);
        }
      },
      clearCombatTransientState: () => {
        this.combatController.clearMatchState();
        this.playerSimController.clearVerticalVelocities();
      },
      getStructureColliders: () => this.collisionIndex.getStructureColliders(),
      getSolidBoxGrid: () => this.collisionIndex.getSolidBoxGrid(),
      getStaticCircleGrid: () => this.collisionIndex.getStaticCircleGrid(),
      getMapCollision: () => this.collisionIndex.getMapCollision(),
      collectStructureSnapshots: () => this.buildingController.collectStructureSnapshots(),
    };
  }

  getModeContext(): GameModeContext {
    return this.modeContext;
  }

  onCreate(options: Partial<CreateGameOptions> = {}): void {
    this.createdAt = Date.now();
    this.simTimeMs = 0;
    this.nextJoinOrder = 0;
    this.nextNpcSeq = 0;
    this.chatService.reset();
    this.pingService.reset();
    this.buildingController.reset();
    this.interactionController.reset();
    this.combatController.reset();
    this.playerSimController.reset();

    this.activeMap = getMapDefinition(options.mapId) ?? getDefaultGameMapDefinition();
    const descriptor = getGameModeDescriptor(
      isGameModeId(options.gameMode) &&
        this.activeMap.supportedModes.includes(options.gameMode)
        ? options.gameMode
        : this.activeMap.defaultGameMode
    );
    this.maxClients = Math.min(
      MAP_GAME_LIMITS.hardMaxPlayers,
      descriptor.maxPlayersOverride ?? this.activeMap.maxPlayers
    );

    const state = new GameState();
    state.gameName = sanitizeDisplayName(
      options.gameName,
      DEFAULT_GAME_NAME,
      MAX_GAME_NAME_LENGTH
    );
    state.mapId = this.activeMap.id;
    state.gameMode = descriptor.id;
    state.phase = 'lobby';
    state.roundNumber = 1;
    this.setState(state);

    this.collisionIndex.setStructureSource(
      () => this.buildingController.collectStructureSnapshots(),
      getCoreStructureDefinition
    );
    this.modeHandler = createGameModeHandler(descriptor.id);
    this.syncMapResources();
    this.modeHandler.onRoomCreate(this.modeContext);
    this.rebuildMapCollision();

    this.registerCommandHandlers();

    this.setSimulationInterval((deltaMs: number) => {
      this.stepSimulation(deltaMs);
    }, 1000 / SIM_RATE_HZ);

    this.setPatchRate(1000 / SIM_RATE_HZ);
    this.metricsRoomKey = this.roomId || 'room';
    this.tickProfiler.setRoomContext(this.metricsRoomKey, descriptor.id, this.activeMap.id);
    registerRoomMetricsSource(this.metricsRoomKey, () => ({
      players: this.state?.players.size ?? 0,
      npcs: this.state?.npcs.size ?? 0,
      structures: this.state?.structures.size ?? 0,
      projectiles: this.state?.projectiles.size ?? 0,
    }));
    logger.info(
      {
        event: 'room.created',
        roomId: this.metricsRoomKey,
        gameMode: descriptor.id,
        mapId: this.activeMap.id,
        maxClients: this.maxClients,
      },
      'Game room created'
    );
    void this.refreshMetadata();
  }

  onJoin(client: Client, options: Partial<JoinGameOptions> = {}): void {
    const joinOrder = this.nextJoinOrder;
    this.nextJoinOrder += 1;

    const isLobby = this.state.phase === 'lobby';
    const spawn = this.computePlayerSpawn(joinOrder);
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
    const hasExplicitJoinBuild = Boolean(options.build);
    if (options.build) {
      applyBuildToPlayerSchema(player, options.build, 'regular');
    } else {
      player.buildType = 'regular';
      player.weaponStyle = 'unarmed';
      player.weaponId = 'weapon_unarmed';
    }
    player.hp = PLAYER_MAX_HP;
    player.maxHp = PLAYER_MAX_HP;
    player.alive = isLobby || hasExplicitJoinBuild;
    player.ready = !isLobby && hasExplicitJoinBuild;
    player.hasChosenBuild = !isLobby && hasExplicitJoinBuild;
    player.pingMs = 0;
    player.lastInputSeq = 0;
    player.joinOrder = joinOrder;
    player.connected = true;

    this.state.players.set(client.sessionId, player);
    this.playerSimController.initPlayer(client.sessionId);
    this.combatController.initPlayer(client.sessionId, player.weaponStyle);
    this.pingService.initClient(client);
    this.modeHandler.onPlayerJoin?.(this.modeContext, player);
    if (!isLobby && hasExplicitJoinBuild) {
      this.modeHandler.onPlayerReadyInMatch?.(this.modeContext, player);
    }

    if (!this.state.hostSessionId) {
      this.state.hostSessionId = client.sessionId;
    }

    void this.refreshMetadata();
    this.chatService.broadcastSystemMessage(`${player.name} joined the realm.`);
  }

  async onLeave(client: Client): Promise<void> {
    const leavingPlayer = this.state.players.get(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.playerSimController.removePlayer(client.sessionId);
    this.combatController.removePlayer(client.sessionId);
    this.pingService.removeClient(client.sessionId);
    this.modeHandler.onPlayerLeave?.(this.modeContext, client.sessionId);

    if (this.state.hostSessionId === client.sessionId) {
      const nextHost = this.state.players.values().next().value;
      this.state.hostSessionId = nextHost?.sessionId ?? '';
    }

    if (leavingPlayer && this.state.players.size > 0) {
      this.chatService.broadcastSystemMessage(`${leavingPlayer.name} left the realm.`);
    }

    await this.refreshMetadata();

    if (this.state.players.size === 0) {
      await this.disconnect();
    }
  }

  onDispose(): void {
    const roomKey = this.metricsRoomKey || this.roomId || 'room';
    unregisterRoomMetricsSource(roomKey);
    logger.info({ event: 'room.disposed', roomId: roomKey }, 'Game room disposed');
    this.chatService.reset();
    this.pingService.reset();
    this.buildingController.reset();
    this.interactionController.reset();
    this.combatController.reset();
    this.playerSimController.reset();
    this.state.players.clear();
    this.state.structures.clear();
    this.state.resources.clear();
    this.state.projectiles.clear();
    this.state.npcs.clear();
  }

  private registerCommandHandlers(): void {
    registerCommand(this, CLIENT_COMMANDS.PLAYER_INPUT, (client, payload) => {
      this.playerSimController.enqueuePlayerInput(client.sessionId, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.PLAYER_ATTACK, (client, payload) => {
      this.combatController.handlePlayerAttack(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.PLAYER_WEAPON, (client, payload) => {
      this.combatController.handlePlayerWeapon(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.PLAYER_SKILL, (client, payload) => {
      this.combatController.handlePlayerSkill(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.PLAYER_RESPAWN, (client) => {
      this.playerSimController.handlePlayerRespawn(client);
    });
    registerCommand(this, CLIENT_COMMANDS.PLAYER_PONG, (client, payload) => {
      this.pingService.handlePlayerPong(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_READY, (client, payload) => {
      this.lobbyController.handleLobbyReady(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_START, (client) => {
      this.lobbyController.handleLobbyStart(client);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_TRANSFER_LEADER, (client, payload) => {
      this.lobbyController.handleLobbyTransferLeader(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_KICK, (client, payload) => {
      this.lobbyController.handleLobbyKick(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, (client, payload) => {
      this.lobbyController.handleLobbyUpdateSettings(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_DISBAND, (client) => {
      this.lobbyController.handleLobbyDisband(client);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_END_GAME, (client) => {
      this.lobbyController.handleLobbyEndGame(client);
    });
    registerCommand(this, CLIENT_COMMANDS.LOBBY_RESET_ROUND, (client) => {
      this.lobbyController.handleLobbyResetRound(client);
    });
    registerCommand(this, CLIENT_COMMANDS.BUILD_PLACE, (client, payload) => {
      this.buildingController.handlePlaceStructures(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.BUILD_REMOVE, (client, payload) => {
      this.buildingController.handleRemoveStructure(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.BUILD_REMOVE_BATCH, (client, payload) => {
      this.buildingController.handleRemoveStructuresBatch(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.BUILD_UPGRADE, (client, payload) => {
      this.buildingController.handleUpgradeStructures(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.OBJECT_INTERACT, (client, payload) => {
      this.interactionController.handleObjectInteract(client, payload);
    });
    registerCommand(this, CLIENT_COMMANDS.WAVE_START_EARLY, (client) => {
      this.modeHandler.onEarlyStartWave?.(this.modeContext, client.sessionId);
    });
    registerCommand(this, CLIENT_COMMANDS.CHAT_SEND, (client, payload) => {
      this.chatService.handleChatSend(client, payload);
    });
  }

  private stepSimulation(deltaMs: number): void {
    const dtSeconds = Math.min(Math.max(deltaMs / 1000, 0), 0.1);
    if (dtSeconds <= 0) {
      return;
    }

    this.tickProfiler.beginTick();

    const nowMs = this.simTimeMs + deltaMs;
    this.simTimeMs = nowMs;

    this.tickProfiler.beginSubphase();
    this.pingService.updateHeartbeats(Date.now());
    this.tickProfiler.endSubphase('ping');

    if (this.state.phase !== 'playing') {
      return;
    }

    this.tickProfiler.beginSubphase();
    this.modeHandler.step(this.modeContext, dtSeconds, nowMs);
    this.tickProfiler.endSubphase('mode_ai');

    this.tickProfiler.beginSubphase();
    this.playerSimController.stepPlayers(dtSeconds, nowMs);
    this.tickProfiler.endSubphase('players');

    this.tickProfiler.beginSubphase();
    this.combatController.step(dtSeconds, nowMs);
    this.tickProfiler.endSubphase('combat');

    this.tickProfiler.endTick(deltaMs, {
      players: this.state.players.size,
      npcs: this.state.npcs.size,
      structures: this.state.structures.size,
      projectiles: this.state.projectiles.size,
    });
  }

  private spawnNpc(params: SpawnNpcParams): NpcSchema | null {
    const arch = getNpcArchetype(params.archetypeId);
    if (!arch) {
      return null;
    }
    this.nextNpcSeq += 1;
    const schema = new NpcSchema();
    schema.id = `npc_${this.nextNpcSeq}`;
    schema.name = params.name ?? arch.name;
    schema.archetypeId = arch.id;
    schema.role = arch.role;
    schema.action = 'idle';
    schema.x = params.x;
    schema.y = params.y ?? 0.5;
    schema.z = params.z;
    schema.rotationY = params.rotationY ?? 0;
    const scaledHp =
      params.maxHpOverride ??
      Math.max(1, Math.round(arch.maxHp * (params.hpMultiplier ?? 1)));
    schema.hp = scaledHp;
    schema.maxHp = scaledHp;
    schema.alive = true;
    schema.sectorIndex = params.sectorIndex ?? -1;
    this.state.npcs.set(schema.id, schema);
    return schema;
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

  private getPlayerSpawnMinRadius(): number {
    return this.modeHandler.getPlayerSpawnMinRadius?.() ?? 0;
  }

  private computePlayerSpawn(joinOrder: number): Vec3 {
    return (
      this.modeHandler.getPlayerSpawnPosition?.(this.modeContext, joinOrder) ??
      computeMapPlayerSpawnPosition(
        this.activeMap,
        joinOrder,
        this.getPlayerSpawnMinRadius()
      )
    );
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
    this.collisionIndex.setMap(this.activeMap, this.collectResourceSnapshots());
    this.buildingController.markDirty(true);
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
