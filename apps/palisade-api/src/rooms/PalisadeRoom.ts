import { Room, type Client } from 'colyseus';
import {
  CLIENT_COMMANDS,
  DEFAULT_GAME_NAME,
  DEFAULT_PLAYER_NAME,
  EMPTY_PLAYER_INPUT,
  MAX_GAME_NAME_LENGTH,
  MAX_PLAYERS,
  SERVER_EVENTS,
  SIM_RATE_HZ,
  applyValidatedPlacements,
  assignPlayerColor,
  computePlayerSpawnPosition,
  createCombatSlowdownState,
  getCoreStructureDefinition,
  isValidStructureId,
  isWeaponStyle,
  resetCombatSlowdownState,
  sanitizeChatSendPayload,
  sanitizeDisplayName,
  sanitizePlaceStructuresPayload,
  sanitizePlayerInput,
  sanitizeRemoveStructurePayload,
  stepCombatSlowdown,
  stepPlayerMovement,
  triggerCombatAttack,
  type BuildRejectionReason,
  type ChatMessageEventPayload,
  type CombatSlowdownState,
  type CreateGameOptions,
  type GameMetadata,
  type JoinGameOptions,
  type PlayerAttackPayload,
  type PlayerInputPayload,
  type PlayerWeaponPayload,
  type RejectedPlacement,
  type ServerEventName,
  type ServerEventPayloads,
  type StructureFootprintRef,
} from '@average.dev/palisade-shared';
import { PalisadeState, PlayerSchema, StructureSchema } from './schema/PalisadeState';

const MAX_QUEUED_INPUTS_PER_PLAYER = 8;
const MIN_ATTACK_INTERVAL_MS = 120;

function describePlacementRejection(rejected: RejectedPlacement): {
  reason: BuildRejectionReason;
  message: string;
} {
  if (rejected.reason === 'unknown_structure') {
    if (isValidStructureId(rejected.structureId)) {
      return {
        reason: 'disallowed_structure',
        message: `Structure "${rejected.structureId}" is not allowed in multiplayer rooms.`,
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
  return {
    reason: 'overlap',
    message: 'Structure placement overlaps an existing structure.',
  };
}

export class PalisadeRoom extends Room<{
  state: PalisadeState;
  metadata: GameMetadata;
}> {
  maxClients = MAX_PLAYERS;
  autoDispose = true;

  private nextJoinOrder = 0;
  private nextStructureSeq = 0;
  private nextChatSeq = 0;
  private metadataKey = '';
  private createdAt = Date.now();
  private readonly latestPlayerInputs = new Map<string, PlayerInputPayload>();
  private readonly pendingPlayerInputs = new Map<string, PlayerInputPayload[]>();
  private readonly lastAttackAtMs = new Map<string, number>();
  private readonly playerCombatStates = new Map<string, CombatSlowdownState>();

  onCreate(options: Partial<CreateGameOptions> = {}): void {
    this.createdAt = Date.now();
    this.nextJoinOrder = 0;
    this.nextStructureSeq = 0;
    this.nextChatSeq = 0;
    this.latestPlayerInputs.clear();
    this.pendingPlayerInputs.clear();
    this.lastAttackAtMs.clear();
    this.playerCombatStates.clear();

    const state = new PalisadeState();
    state.gameName = sanitizeDisplayName(
      options.gameName,
      DEFAULT_GAME_NAME,
      MAX_GAME_NAME_LENGTH
    );
    state.createdAt = this.createdAt;
    this.setState(state);

    this.onMessage(CLIENT_COMMANDS.PLAYER_INPUT, (client, payload: unknown) => {
      this.enqueuePlayerInput(client.sessionId, payload);
    });

    this.onMessage(CLIENT_COMMANDS.PLAYER_ATTACK, (client, payload: unknown) => {
      this.handlePlayerAttack(client, payload);
    });

    this.onMessage(CLIENT_COMMANDS.PLAYER_WEAPON, (client, payload: unknown) => {
      this.handlePlayerWeapon(client, payload);
    });

    this.onMessage(CLIENT_COMMANDS.BUILD_PLACE, (client, payload: unknown) => {
      this.handlePlaceStructures(client, payload);
    });

    this.onMessage(CLIENT_COMMANDS.BUILD_REMOVE, (client, payload: unknown) => {
      this.handleRemoveStructure(client, payload);
    });

    this.onMessage(CLIENT_COMMANDS.CHAT_SEND, (client, payload: unknown) => {
      this.handleChatSend(client, payload);
    });

    this.setSimulationInterval((deltaMs: number) => {
      this.stepSimulation(deltaMs);
    }, 1000 / SIM_RATE_HZ);

    this.setPatchRate(1000 / SIM_RATE_HZ);
    void this.refreshMetadata();
  }

  onJoin(client: Client, options: Partial<JoinGameOptions> = {}): void {
    const joinOrder = this.nextJoinOrder;
    this.nextJoinOrder += 1;

    const spawn = computePlayerSpawnPosition(joinOrder);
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
    player.weaponStyle = 'unarmed';
    player.lastInputSeq = 0;
    player.joinOrder = joinOrder;
    player.connected = true;

    this.state.players.set(client.sessionId, player);
    this.latestPlayerInputs.set(client.sessionId, { ...EMPTY_PLAYER_INPUT });
    this.pendingPlayerInputs.set(client.sessionId, []);
    this.playerCombatStates.set(client.sessionId, createCombatSlowdownState('unarmed'));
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
    this.latestPlayerInputs.clear();
    this.pendingPlayerInputs.clear();
    this.lastAttackAtMs.clear();
    this.playerCombatStates.clear();
    this.state.players.clear();
    this.state.structures.clear();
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
    player.weaponStyle = record.weaponStyle;
    const combatState = this.getOrCreateCombatState(client.sessionId, record.weaponStyle);
    combatState.activeStyle = record.weaponStyle;
    resetCombatSlowdownState(combatState);
  }

  private handlePlayerAttack(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player) {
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
    const weaponStyle = isWeaponStyle(record.weaponStyle)
      ? record.weaponStyle
      : player.weaponStyle;
    const explicitStep = record.comboStep === 2 ? 2 : undefined;
    const combatState = this.getOrCreateCombatState(client.sessionId, weaponStyle);
    triggerCombatAttack(combatState, weaponStyle, explicitStep);

    this.broadcastEvent(SERVER_EVENTS.PLAYER_ATTACK, {
      sessionId: client.sessionId,
      comboStep: record.comboStep === 2 ? 2 : 1,
      weaponStyle,
      timestamp: now,
    });
  }

  private getOrCreateCombatState(
    sessionId: string,
    fallbackStyle: PlayerSchema['weaponStyle'] = 'unarmed'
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

    const now = Date.now();
    for (const item of accepted) {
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

      this.state.structures.set(schema.id, schema);
    }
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

    if (structure.ownerSessionId !== client.sessionId) {
      this.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'not_owner',
        message: 'Only the creator can remove this structure.',
        structureId: sanitized.structureId,
      });
      return;
    }

    this.state.structures.delete(sanitized.structureId);
  }

  private stepSimulation(deltaMs: number): void {
    const dtSeconds = Math.min(Math.max(deltaMs / 1000, 0), 0.1);
    if (dtSeconds <= 0) {
      return;
    }

    this.state.players.forEach((player, sessionId) => {
      this.simulatePlayer(player, sessionId, dtSeconds);
    });
  }

  private simulatePlayer(player: PlayerSchema, sessionId: string, dtSeconds: number): void {
    const combatState = this.getOrCreateCombatState(sessionId, player.weaponStyle);
    const queue = this.pendingPlayerInputs.get(sessionId);
    if (!queue || queue.length === 0) {
      const latest = this.latestPlayerInputs.get(sessionId) ?? EMPTY_PLAYER_INPUT;
      const moveSpeedMultiplier = stepCombatSlowdown(combatState, dtSeconds);
      stepPlayerMovement(player, latest, dtSeconds, { moveSpeedMultiplier });
      if (typeof latest.seq === 'number' && latest.seq > player.lastInputSeq) {
        player.lastInputSeq = latest.seq;
      }
      return;
    }

    const subDt = dtSeconds / queue.length;
    for (const input of queue) {
      const moveSpeedMultiplier = stepCombatSlowdown(combatState, subDt);
      stepPlayerMovement(player, input, subDt, { moveSpeedMultiplier });
      if (typeof input.seq === 'number' && input.seq > player.lastInputSeq) {
        player.lastInputSeq = input.seq;
      }
      this.latestPlayerInputs.set(sessionId, input);
    }
    queue.length = 0;
  }

  private refreshMetadata(): Promise<void> | void {
    const host = this.state.players.get(this.state.hostSessionId);
    const metadata: GameMetadata = {
      gameName: this.state.gameName,
      hostName: host?.name ?? '',
      playerCount: this.state.players.size,
      maxPlayers: this.maxClients,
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
