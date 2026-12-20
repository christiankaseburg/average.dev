import { Client, Room } from 'colyseus';
import {
  BUILDER_CONSTANTS,
  COMBAT_CONSTANTS,
  EQUIPMENT_SLOT_META,
  GAME_CONSTANTS,
  INVENTORY_CONSTANTS,
  MESSAGE_TYPES,
  MOVEMENT_CONSTANTS,
  WEAPON_DEFINITIONS,
  clampPlacementToArena,
  doesStructureOverlapAnyCircle,
  getBuildableDefinition,
  hasStructureOverlap,
  isRemovableGearSlot,
  isValidBuildableId,
  type ArenaItemSnapshot,
  type AttackPayload,
  type BlockingCircle,
  type DropItemPayload,
  type EquipFromInventoryPayload,
  type EquipLoadoutPayload,
  type EquipmentSlot,
  type GearSlotId,
  type LobbyMetadata,
  type LootPlayerPayload,
  type PickupItemPayload,
  type PlaceStructurePayload,
  type PlacedStructureSnapshot,
  type PlayerInputPayload,
  type RemoveStructurePayload,
  type SetReadyPayload,
  type UnequipSlotPayload,
  type UpdateStructurePayload,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import type { MatchRepository } from '../persistence/matchRepository';
import {
  createProjectile,
  extractEquipmentLoadout,
  findItemInPickupRange,
  generateArenaItems,
  isValidEquipmentSlot,
  isValidWeaponType,
  resolveAttackHit,
  stepProjectile,
  type CombatPlayer,
  type ProjectileRuntime,
} from '../systems/combatSystem';
import {
  EMPTY_PLAYER_INPUT,
  computeSpawnPosition,
  normalizeYaw,
  sanitizePlayerInput,
  stepPlayerMovement,
} from '../systems/movementSystem';
import {
  ArenaItemState,
  BattleRoyaleState,
  ChatMessageState,
  EquipmentState,
  InventoryItemState,
  PlacedStructureState,
  PlayerState,
  ProjectileState,
} from './schema/BattleRoyaleState';

export interface BattleRoyaleRoomOptions {
  lobbyName?: string;
  maxPlayers?: number;
  playerName?: string;
  matchRepository?: MatchRepository;
}

const MAX_LOBBY_NAME_LENGTH = 40;
const MAX_PLAYER_NAME_LENGTH = 24;
const MAX_CHAT_MESSAGE_LENGTH = 280;
const MAX_CHAT_HISTORY = 100;

function sanitizeText(raw: unknown, maxLength: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, maxLength);
  return trimmed || fallback;
}

function extractChatText(payload: unknown): string {
  if (typeof payload === 'string') {
    return payload.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
  }
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'text' in payload &&
    typeof (payload as { text?: unknown }).text === 'string'
  ) {
    return (payload as { text: string }).text.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
  }
  return '';
}

function clampCoord(value: number, arenaSize: number): number {
  const halfBound = Math.max(0, arenaSize / 2 - 1);
  return Math.max(-halfBound, Math.min(halfBound, value));
}

export class BattleRoyaleRoom extends Room<{
  state: BattleRoyaleState;
  metadata: LobbyMetadata;
}> {
  private createdAt = Date.now();
  private matchStartedAt = new Date().toISOString();
  private matchRepository?: MatchRepository;
  private readonly playerInputs = new Map<string, PlayerInputPayload>();
  private readonly actionLockUntil = new Map<string, number>();
  private readonly lastAttackAt = new Map<string, number>();
  private readonly chargingPlayers = new Map<string, WeaponType>();
  private readonly chargingStartedAt = new Map<string, number>();
  private readonly activeProjectiles = new Map<string, ProjectileRuntime>();
  private countdownRemainingMs = 0;
  private spawnIndex = 0;
  private nextItemSeq = 1;
  private nextProjectileSeq = 1;
  private nextStructureSeq = 1;

  onCreate(options: BattleRoyaleRoomOptions = {}): void {
    const lobbyName = sanitizeText(
      options.lobbyName,
      MAX_LOBBY_NAME_LENGTH,
      'Barrowfolk Arena'
    );
    const maxPlayers = Math.max(
      GAME_CONSTANTS.MIN_PLAYERS_TO_START,
      Math.min(options.maxPlayers ?? GAME_CONSTANTS.MAX_PLAYERS_DEFAULT, 64)
    );

    this.maxClients = maxPlayers;
    this.createdAt = Date.now();
    this.matchRepository = options.matchRepository;

    const state = new BattleRoyaleState();
    state.lobbyName = lobbyName;
    state.phase = 'lobby';
    state.maxPlayers = maxPlayers;
    state.arenaSize = GAME_CONSTANTS.ARENA_SIZE;
    this.setState(state);

    this.spawnArenaItems();
    void this.syncMetadata();

    this.onMessage(MESSAGE_TYPES.CHAT, (client, payload: unknown) => {
      this.handleChatMessage(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.SET_READY, (client, payload: unknown) => {
      this.handleSetReady(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.START_MATCH, (client) => {
      this.handleStartMatch(client);
    });

    this.onMessage(MESSAGE_TYPES.RESET_MATCH, (client) => {
      this.handleResetMatch(client);
    });

    this.onMessage(MESSAGE_TYPES.PLAYER_INPUT, (client, payload: unknown) => {
      this.playerInputs.set(client.sessionId, sanitizePlayerInput(payload));
    });

    this.onMessage(MESSAGE_TYPES.EQUIP_LOADOUT, (client, payload: unknown) => {
      this.handleEquipLoadout(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.EQUIP_FROM_INVENTORY, (client, payload: unknown) => {
      this.handleEquipFromInventory(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.UNEQUIP_SLOT, (client, payload: unknown) => {
      this.handleUnequipSlot(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.DROP_ITEM, (client, payload: unknown) => {
      this.handleDropItem(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.PICKUP_ITEM, (client, payload: unknown) => {
      this.handlePickupItem(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.LOOT_PLAYER, (client, payload: unknown) => {
      this.handleLootPlayer(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.ATTACK, (client, payload: unknown) => {
      this.handleAttack(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.PLACE_STRUCTURE, (client, payload: unknown) => {
      this.handlePlaceStructure(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.UPDATE_STRUCTURE, (client, payload: unknown) => {
      this.handleUpdateStructure(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.REMOVE_STRUCTURE, (client, payload: unknown) => {
      this.handleRemoveStructure(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.CLEAR_STRUCTURES, (client) => {
      this.handleClearStructures(client);
    });

    this.setSimulationInterval(
      (deltaTimeMs) => {
        this.stepSimulation(deltaTimeMs);
      },
      1000 / GAME_CONSTANTS.TICK_RATE_HZ
    );
  }

  onJoin(client: Client, options: BattleRoyaleRoomOptions = {}): void {
    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.name = sanitizeText(
      options.playerName,
      MAX_PLAYER_NAME_LENGTH,
      `Player-${client.sessionId.slice(0, 4)}`
    );
    player.health = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
    player.maxHealth = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
    player.kills = 0;
    player.isAlive = true;
    player.weapon = 'unarmed';
    player.action = 'idle';
    player.attackSeq = 0;
    player.isReady = false;
    player.assetsLoaded = false;

    const spawn = computeSpawnPosition(this.spawnIndex, this.state.arenaSize);
    this.spawnIndex += 1;
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.vy = 0;
    player.rotationY = spawn.rotationY;

    const equipment = new EquipmentState();
    equipment.applyDefaults();
    player.equipment = equipment;

    const isFirstPlayer = !this.state.hostSessionId;
    if (isFirstPlayer) {
      this.state.hostSessionId = client.sessionId;
      player.isHost = true;
    }

    this.playerInputs.set(client.sessionId, { ...EMPTY_PLAYER_INPUT });
    this.state.players.set(client.sessionId, player);
    this.pushSystemMessage(`${player.name} joined the lobby.`);
    void this.syncMetadata();
  }

  onLeave(client: Client): void {
    const leavingPlayer = this.state.players.get(client.sessionId);
    const leavingName = leavingPlayer?.name ?? `Player-${client.sessionId.slice(0, 4)}`;
    const wasHost = this.state.hostSessionId === client.sessionId;

    this.playerInputs.delete(client.sessionId);
    this.actionLockUntil.delete(client.sessionId);
    this.lastAttackAt.delete(client.sessionId);
    this.chargingPlayers.delete(client.sessionId);
    this.chargingStartedAt.delete(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.pushSystemMessage(`${leavingName} left the lobby.`);

    if (wasHost) {
      const nextHost = this.state.players.values().next().value;
      if (nextHost) {
        this.state.hostSessionId = nextHost.sessionId;
        nextHost.isHost = true;
        this.pushSystemMessage(`${nextHost.name} is now the host.`);
      } else {
        this.state.hostSessionId = '';
      }
    }

    void this.syncMetadata();
  }

  private spawnArenaItems(): void {
    this.state.items.clear();
    const generated = generateArenaItems(this.state.arenaSize);
    for (const item of generated) {
      const itemState = new ArenaItemState();
      itemState.id = item.id;
      itemState.kind = item.kind;
      itemState.label = item.label;
      itemState.weapon = item.weapon ?? '';
      itemState.slot = item.slot ?? '';
      itemState.visualType = item.visualType;
      itemState.x = item.x;
      itemState.z = item.z;
      this.state.items.set(item.id, itemState);
    }
  }

  private clearProjectiles(): void {
    this.activeProjectiles.clear();
    this.state.projectiles.clear();
  }

  private toItemSnapshotList(): ArenaItemSnapshot[] {
    const list: ArenaItemSnapshot[] = [];
    this.state.items.forEach((item) => {
      list.push({
        id: item.id,
        kind: item.kind,
        label: item.label,
        weapon: isValidWeaponType(item.weapon) ? item.weapon : undefined,
        slot: isValidEquipmentSlot(item.slot) ? item.slot : undefined,
        visualType: item.visualType === 'orb' ? 'orb' : 'model',
        x: item.x,
        z: item.z,
      });
    });
    return list;
  }

  private toStructureSnapshotList(): PlacedStructureSnapshot[] {
    const list: PlacedStructureSnapshot[] = [];
    this.state.structures.forEach((s) => {
      list.push({
        id: s.id,
        buildableId: s.buildableId,
        x: s.x,
        y: s.y,
        z: s.z,
        rotationY: s.rotationY,
        ownerSessionId: s.ownerSessionId,
        createdAt: s.createdAt,
      });
    });
    return list;
  }

  private toAlivePlayerCircles(): BlockingCircle[] {
    const circles: BlockingCircle[] = [];
    this.state.players.forEach((p) => {
      if (!p.isAlive) return;
      circles.push({
        x: p.x,
        z: p.z,
        radius: MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
      });
    });
    return circles;
  }

  private buildCombatPlayerProxies(): {
    playersList: PlayerState[];
    combatPlayers: CombatPlayer[];
  } {
    const playersList: PlayerState[] = [];
    const combatPlayers: CombatPlayer[] = [];
    this.state.players.forEach((p) => {
      playersList.push(p);
      combatPlayers.push({
        sessionId: p.sessionId,
        name: p.name,
        x: p.x,
        z: p.z,
        rotationY: p.rotationY,
        health: p.health,
        isAlive: p.isAlive,
        kills: p.kills,
        weapon: p.weapon,
        action: p.action,
        equipment: extractEquipmentLoadout(p.equipment),
      });
    });
    return { playersList, combatPlayers };
  }

  private syncCombatPlayersToSchema(
    playersList: PlayerState[],
    combatPlayers: CombatPlayer[]
  ): void {
    for (const proxy of combatPlayers) {
      const schemaPlayer = playersList.find((p) => p.sessionId === proxy.sessionId);
      if (!schemaPlayer) continue;
      schemaPlayer.health = proxy.health;
      schemaPlayer.isAlive = proxy.isAlive;
      schemaPlayer.kills = proxy.kills;
      if (!proxy.isAlive) {
        schemaPlayer.action = 'death';
        this.chargingPlayers.delete(proxy.sessionId);
        this.chargingStartedAt.delete(proxy.sessionId);
      }
    }
  }

  private stepSimulation(deltaTimeMs: number): void {
    if (this.state.phase === 'countdown') {
      this.countdownRemainingMs -= Math.max(0, deltaTimeMs);
      const nextSeconds = Math.max(0, Math.ceil(this.countdownRemainingMs / 1000));
      if (nextSeconds !== this.state.countdownSeconds) {
        this.state.countdownSeconds = nextSeconds;
      }
      if (this.countdownRemainingMs <= 0) {
        this.countdownRemainingMs = 0;
        this.state.countdownSeconds = 0;
        this.state.phase = 'playing';
        this.matchStartedAt = new Date().toISOString();
        this.pushSystemMessage('Fight!');
        void this.syncMetadata();
      }
      return;
    }

    if (this.state.phase !== 'playing') return;

    const dtSeconds = Math.min(Math.max(deltaTimeMs / 1000, 0), 0.1);
    const now = Date.now();
    const structures =
      this.state.structures.size > 0 ? this.toStructureSnapshotList() : [];

    this.state.players.forEach((player, sessionId) => {
      const input = this.playerInputs.get(sessionId) ?? EMPTY_PLAYER_INPUT;
      const isCharging = this.chargingPlayers.has(sessionId);
      const isAttackLocked = now < (this.actionLockUntil.get(sessionId) ?? 0);
      const isAttacking = isCharging || isAttackLocked;

      const weaponDef = WEAPON_DEFINITIONS[player.weapon] ?? WEAPON_DEFINITIONS.unarmed;
      const moveSpeedMultiplier = isAttacking
        ? weaponDef.moveSpeedMultiplierWhileAttacking
        : 1;

      stepPlayerMovement(player, input, dtSeconds, this.state.arenaSize, {
        lockAction: isAttacking,
        moveSpeedMultiplier,
        structures,
      });
    });

    if (this.activeProjectiles.size > 0) {
      this.stepProjectiles(dtSeconds, structures);
    }
  }

  private stepProjectiles(
    dtSeconds: number,
    structures: readonly PlacedStructureSnapshot[]
  ): void {
    const { playersList, combatPlayers } = this.buildCombatPlayerProxies();
    let anyElimination = false;

    for (const [id, proj] of Array.from(this.activeProjectiles.entries())) {
      const step = stepProjectile(
        proj,
        dtSeconds,
        this.state.arenaSize,
        combatPlayers,
        structures
      );
      const schemaProj = this.state.projectiles.get(id);

      if (step.hit) {
        this.syncCombatPlayersToSchema(playersList, combatPlayers);
        if (step.hit.eliminated) {
          anyElimination = true;
          const attacker = this.state.players.get(proj.ownerSessionId);
          this.pushSystemMessage(
            `${attacker?.name ?? 'Unknown'} eliminated ${step.hit.targetName}!`
          );
        }
      }

      if (step.expired) {
        this.activeProjectiles.delete(id);
        this.state.projectiles.delete(id);
      } else if (schemaProj) {
        schemaProj.x = proj.x;
        schemaProj.y = proj.y;
        schemaProj.z = proj.z;
      }
    }

    if (anyElimination) {
      this.checkWinCondition();
    }
  }

  private addPickedItemToInventory(player: PlayerState, item: ArenaItemSnapshot): void {
    const invItem = new InventoryItemState();
    invItem.id = item.id;
    invItem.kind = item.kind;
    invItem.label = item.label;
    invItem.weapon = item.weapon ?? '';
    invItem.slot = item.slot ?? '';
    invItem.visualType = item.visualType;
    player.inventory.push(invItem);
    this.pushSystemMessage(`${player.name} picked up ${item.label}.`);
  }

  private makeWeaponInventoryItem(weapon: WeaponType): InventoryItemState {
    const item = new InventoryItemState();
    item.id = `inv-${this.nextItemSeq++}`;
    item.kind = 'weapon';
    item.label = WEAPON_DEFINITIONS[weapon].label;
    item.weapon = weapon;
    item.slot = '';
    item.visualType = 'model';
    return item;
  }

  private makeSlotInventoryItem(slot: EquipmentSlot): InventoryItemState {
    const item = new InventoryItemState();
    item.id = `inv-${this.nextItemSeq++}`;
    item.kind = 'armor';
    item.label = EQUIPMENT_SLOT_META[slot].label;
    item.weapon = '';
    item.slot = slot;
    item.visualType = 'model';
    return item;
  }

  private handleSetReady(client: Client, payload: unknown): void {
    if (this.state.phase !== 'lobby') return;
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as SetReadyPayload;
    if (typeof data.assetsLoaded === 'boolean') {
      player.assetsLoaded = data.assetsLoaded;
    }
    if (typeof data.isReady === 'boolean') {
      player.isReady = data.isReady && player.assetsLoaded;
    }
  }

  private handleEquipLoadout(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as EquipLoadoutPayload;

    if (data.weapon !== undefined && isValidWeaponType(data.weapon)) {
      player.weapon = data.weapon;
      this.chargingPlayers.delete(client.sessionId);
      this.chargingStartedAt.delete(client.sessionId);
    }

    if (data.equipment && typeof data.equipment === 'object') {
      for (const [slot, value] of Object.entries(data.equipment)) {
        if (isValidEquipmentSlot(slot) && typeof value === 'boolean') {
          player.equipment[slot] = value;
        }
      }
    }
  }

  private handleEquipFromInventory(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (typeof payload !== 'object' || payload === null) return;

    const { itemId } = payload as EquipFromInventoryPayload;
    if (typeof itemId !== 'string' || !itemId) return;

    const idx = player.inventory.findIndex((i) => i.id === itemId);
    if (idx < 0) return;

    const item = player.inventory[idx];
    player.inventory.splice(idx, 1);

    if (item.kind === 'weapon' && isValidWeaponType(item.weapon)) {
      if (player.weapon !== 'unarmed') {
        player.inventory.push(this.makeWeaponInventoryItem(player.weapon));
      }
      player.weapon = item.weapon;
      this.chargingPlayers.delete(client.sessionId);
      this.chargingStartedAt.delete(client.sessionId);
      return;
    }

    if (item.kind === 'armor' && isValidEquipmentSlot(item.slot)) {
      if (player.equipment[item.slot]) {
        player.inventory.push(this.makeSlotInventoryItem(item.slot));
      }
      player.equipment[item.slot] = true;
    }
  }

  private handleUnequipSlot(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (player.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS) return;
    if (typeof payload !== 'object' || payload === null) return;

    const { slot } = payload as UnequipSlotPayload;
    if (slot === 'weapon') {
      if (player.weapon === 'unarmed') return;
      player.inventory.push(this.makeWeaponInventoryItem(player.weapon));
      player.weapon = 'unarmed';
      this.chargingPlayers.delete(client.sessionId);
      this.chargingStartedAt.delete(client.sessionId);
      return;
    }

    if (isValidEquipmentSlot(slot) && player.equipment[slot]) {
      if (!isRemovableGearSlot(slot)) return;
      player.inventory.push(this.makeSlotInventoryItem(slot));
      player.equipment[slot] = false;
    }
  }

  private handleDropItem(client: Client, payload: unknown): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as DropItemPayload;
    let dropped: {
      kind: 'weapon' | 'armor';
      label: string;
      weapon: string;
      slot: string;
      visualType: 'model' | 'orb';
    } | null = null;

    if (data.source === 'inventory' && typeof data.itemId === 'string') {
      const idx = player.inventory.findIndex((i) => i.id === data.itemId);
      if (idx < 0) return;
      const invItem = player.inventory[idx];
      dropped = {
        kind: invItem.kind,
        label: invItem.label,
        weapon: invItem.weapon,
        slot: invItem.slot,
        visualType: invItem.visualType === 'orb' ? 'orb' : 'model',
      };
      player.inventory.splice(idx, 1);
    } else if (data.source === 'equipped' && data.slot) {
      const slot = data.slot as GearSlotId;
      if (slot === 'weapon') {
        if (player.weapon === 'unarmed') return;
        dropped = {
          kind: 'weapon',
          label: WEAPON_DEFINITIONS[player.weapon].label,
          weapon: player.weapon,
          slot: '',
          visualType: 'model',
        };
        player.weapon = 'unarmed';
        this.chargingPlayers.delete(client.sessionId);
        this.chargingStartedAt.delete(client.sessionId);
      } else if (isValidEquipmentSlot(slot) && player.equipment[slot]) {
        if (!isRemovableGearSlot(slot)) return;
        dropped = {
          kind: 'armor',
          label: EQUIPMENT_SLOT_META[slot].label,
          weapon: '',
          slot,
          visualType: 'model',
        };
        player.equipment[slot] = false;
      }
    }

    if (!dropped) return;

    const dropId = `drop-${this.nextItemSeq++}`;
    const dropX = clampCoord(
      player.x + Math.sin(player.rotationY) * INVENTORY_CONSTANTS.DROP_DISTANCE,
      this.state.arenaSize
    );
    const dropZ = clampCoord(
      player.z + Math.cos(player.rotationY) * INVENTORY_CONSTANTS.DROP_DISTANCE,
      this.state.arenaSize
    );

    const itemState = new ArenaItemState();
    itemState.id = dropId;
    itemState.kind = dropped.kind;
    itemState.label = dropped.label;
    itemState.weapon = dropped.weapon;
    itemState.slot = dropped.slot;
    itemState.visualType = dropped.visualType;
    itemState.x = Number(dropX.toFixed(2));
    itemState.z = Number(dropZ.toFixed(2));

    this.state.items.set(dropId, itemState);
    this.pushSystemMessage(`${player.name} dropped ${dropped.label}.`);
  }

  private handlePickupItem(client: Client, payload: unknown): void {
    if (this.state.phase !== 'playing') return;
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (player.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS) return;

    const requestedId =
      typeof payload === 'object' &&
      payload !== null &&
      'itemId' in payload &&
      typeof (payload as PickupItemPayload).itemId === 'string'
        ? (payload as PickupItemPayload).itemId
        : undefined;

    const items = this.toItemSnapshotList();
    let picked: ArenaItemSnapshot | null = null;

    if (requestedId) {
      const target = items.find((i) => i.id === requestedId);
      if (target) {
        const dist = Math.hypot(target.x - player.x, target.z - player.z);
        if (dist <= COMBAT_CONSTANTS.PICKUP_RADIUS + 0.35) {
          picked = target;
        }
      }
    } else {
      picked = findItemInPickupRange(player, items);
    }

    if (!picked || !this.state.items.has(picked.id)) return;

    this.addPickedItemToInventory(player, picked);
    this.state.items.delete(picked.id);
  }

  private clearPlayerCharging(sessionId: string): void {
    this.chargingPlayers.delete(sessionId);
    this.chargingStartedAt.delete(sessionId);
  }

  private handleLootPlayer(client: Client, payload: unknown): void {
    if (this.state.phase !== 'playing' && this.state.phase !== 'ended') return;
    const looter = this.state.players.get(client.sessionId);
    if (!looter || !looter.isAlive) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as LootPlayerPayload;
    if (typeof data.targetSessionId !== 'string' || !data.targetSessionId) return;

    const target = this.state.players.get(data.targetSessionId);
    if (!target || target.sessionId === looter.sessionId || target.isAlive) return;

    const dist = Math.hypot(target.x - looter.x, target.z - looter.z);
    if (dist > COMBAT_CONSTANTS.LOOT_CORPSE_RADIUS + 0.4) return;

    const autoEquip = Boolean(data.autoEquip);

    if (data.source === 'equipped') {
      this.lootEquippedFromTarget(looter, target, data.slot, autoEquip);
      return;
    }

    if (data.source === 'inventory') {
      this.lootInventoryFromTarget(looter, target, data.itemId, autoEquip);
    }
  }

  private lootEquippedFromTarget(
    looter: PlayerState,
    target: PlayerState,
    slot: GearSlotId | undefined,
    autoEquip: boolean
  ): void {
    if (slot === 'weapon') {
      if (target.weapon === 'unarmed' || !isValidWeaponType(target.weapon)) return;
      const weapon = target.weapon;
      if (autoEquip && looter.weapon === 'unarmed') {
        looter.weapon = weapon;
        this.clearPlayerCharging(looter.sessionId);
      } else {
        if (looter.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS) return;
        looter.inventory.push(this.makeWeaponInventoryItem(weapon));
      }
      target.weapon = 'unarmed';
      this.pushSystemMessage(
        `${looter.name} looted ${WEAPON_DEFINITIONS[weapon].label} from ${target.name}.`
      );
      return;
    }

    if (!slot || !isValidEquipmentSlot(slot) || !target.equipment[slot]) return;
    if (autoEquip && !looter.equipment[slot]) {
      looter.equipment[slot] = true;
    } else {
      if (looter.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS) return;
      looter.inventory.push(this.makeSlotInventoryItem(slot));
    }
    target.equipment[slot] = false;
    this.pushSystemMessage(
      `${looter.name} looted ${EQUIPMENT_SLOT_META[slot].label} from ${target.name}.`
    );
  }

  private lootInventoryFromTarget(
    looter: PlayerState,
    target: PlayerState,
    itemId: string | undefined,
    autoEquip: boolean
  ): void {
    if (typeof itemId !== 'string' || !itemId) return;
    const idx = target.inventory.findIndex((i) => i.id === itemId);
    if (idx < 0) return;

    const invItem = target.inventory[idx];
    const equipWeapon =
      autoEquip &&
      invItem.kind === 'weapon' &&
      isValidWeaponType(invItem.weapon) &&
      looter.weapon === 'unarmed';
    const equipArmorOrCloth =
      autoEquip &&
      invItem.kind === 'armor' &&
      isValidEquipmentSlot(invItem.slot) &&
      !looter.equipment[invItem.slot];

    if (equipWeapon) {
      looter.weapon = invItem.weapon as WeaponType;
      this.clearPlayerCharging(looter.sessionId);
    } else if (equipArmorOrCloth) {
      looter.equipment[invItem.slot as EquipmentSlot] = true;
    } else {
      if (looter.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS) return;
      // Always instantiate a fresh InventoryItemState — moving a Schema instance
      // directly across Colyseus ArraySchemas corrupts parent tracking.
      const copied = new InventoryItemState();
      copied.id = `inv-${this.nextItemSeq++}`;
      copied.kind = invItem.kind;
      copied.label = invItem.label;
      copied.weapon = invItem.weapon;
      copied.slot = invItem.slot;
      copied.visualType = invItem.visualType === 'orb' ? 'orb' : 'model';
      looter.inventory.push(copied);
    }

    const label = invItem.label;
    target.inventory.splice(idx, 1);
    this.pushSystemMessage(`${looter.name} looted ${label} from ${target.name}.`);
  }

  private handleAttack(client: Client, payload: unknown): void {
    const attacker = this.state.players.get(client.sessionId);
    if (!attacker || !attacker.isAlive) return;
    if (this.state.phase !== 'playing') return;

    const attackPayload =
      typeof payload === 'object' && payload !== null
        ? (payload as AttackPayload)
        : undefined;
    const phase = attackPayload?.phase ?? 'start';

    if (
      typeof attackPayload?.aimRotationY === 'number' &&
      Number.isFinite(attackPayload.aimRotationY)
    ) {
      const aimYaw = normalizeYaw(attackPayload.aimRotationY);
      attacker.rotationY = aimYaw;
      const existingInput = this.playerInputs.get(client.sessionId);
      if (existingInput) {
        existingInput.aimRotationY = aimYaw;
      }
    }
    const now = Date.now();
    const weapon: WeaponType = isValidWeaponType(attacker.weapon)
      ? attacker.weapon
      : 'unarmed';
    const weaponDef = WEAPON_DEFINITIONS[weapon];

    if (weaponDef.attackStyle === 'charged_ranged') {
      if (phase === 'start') {
        this.chargingPlayers.set(client.sessionId, weapon);
        this.chargingStartedAt.set(client.sessionId, now);
        attacker.action = weaponDef.animations.charge ?? weaponDef.animations.primary;
        attacker.attackSeq += 1;
        return;
      }

      if (!this.chargingPlayers.has(client.sessionId)) return;
      const startedAt = this.chargingStartedAt.get(client.sessionId) ?? now;
      this.chargingPlayers.delete(client.sessionId);
      this.chargingStartedAt.delete(client.sessionId);

      const last = this.lastAttackAt.get(client.sessionId) ?? 0;
      if (now - last < weaponDef.cooldownMs) {
        attacker.action = 'idle';
        return;
      }

      const maxChargeMs =
        weaponDef.projectile?.maxChargeMs ?? COMBAT_CONSTANTS.BOW_MAX_CHARGE_MS;
      const chargeRatio = Math.max(0, Math.min(1, (now - startedAt) / maxChargeMs));
      const releaseDurationMs = Math.round(
        COMBAT_CONSTANTS.BOW_MIN_RELEASE_MS +
          (COMBAT_CONSTANTS.BOW_MAX_RELEASE_MS - COMBAT_CONSTANTS.BOW_MIN_RELEASE_MS) *
            chargeRatio
      );

      this.lastAttackAt.set(client.sessionId, now);
      attacker.action = weaponDef.animations.release ?? weaponDef.animations.primary;
      attacker.attackSeq += 1;
      this.actionLockUntil.set(client.sessionId, now + releaseDurationMs);

      const projectileId = `proj-${this.nextProjectileSeq++}`;
      const runtimeProj = createProjectile(projectileId, attacker, weaponDef, chargeRatio);
      if (runtimeProj) {
        this.activeProjectiles.set(projectileId, runtimeProj);
        const schemaProj = new ProjectileState();
        schemaProj.id = runtimeProj.id;
        schemaProj.ownerSessionId = runtimeProj.ownerSessionId;
        schemaProj.kind = runtimeProj.kind;
        schemaProj.x = runtimeProj.x;
        schemaProj.y = runtimeProj.y;
        schemaProj.z = runtimeProj.z;
        schemaProj.rotationY = runtimeProj.rotationY;
        this.state.projectiles.set(projectileId, schemaProj);
      }
      return;
    }

    if (phase === 'release') return;

    const last = this.lastAttackAt.get(client.sessionId) ?? 0;
    if (now - last < weaponDef.cooldownMs) return;

    this.lastAttackAt.set(client.sessionId, now);
    attacker.action = weaponDef.animations.primary;
    attacker.attackSeq += 1;
    this.actionLockUntil.set(client.sessionId, now + weaponDef.attackDurationMs);
    this.executeMeleeHit(attacker, weapon);
  }

  private executeMeleeHit(attacker: PlayerState, weapon: WeaponType): void {
    const { playersList, combatPlayers } = this.buildCombatPlayerProxies();
    const attackerProxy = combatPlayers.find(
      (p) => p.sessionId === attacker.sessionId
    );
    if (!attackerProxy) return;

    const result = resolveAttackHit(attackerProxy, combatPlayers, weapon);
    if (!result) return;

    this.syncCombatPlayersToSchema(playersList, combatPlayers);

    if (result.eliminated) {
      this.pushSystemMessage(`${attacker.name} eliminated ${result.targetName}!`);
      this.checkWinCondition();
    }
  }

  private checkWinCondition(): void {
    if (this.state.phase !== 'playing') return;
    if (this.state.players.size < GAME_CONSTANTS.MIN_PLAYERS_TO_START) return;

    const alivePlayers: PlayerState[] = [];
    this.state.players.forEach((p) => {
      if (p.isAlive) alivePlayers.push(p);
    });

    if (alivePlayers.length > 1) return;

    const winner = alivePlayers[0];
    this.state.phase = 'ended';
    this.state.winnerSessionId = winner?.sessionId ?? '';

    if (winner) {
      this.pushSystemMessage(`${winner.name} wins the Battle Royale!`);
      if (this.matchRepository) {
        void this.matchRepository.recordMatch({
          id: `${this.roomId}-${Date.now()}`,
          roomId: this.roomId,
          lobbyName: this.state.lobbyName,
          winnerSessionId: winner.sessionId,
          winnerName: winner.name,
          playerCount: this.state.players.size,
          startedAt: this.matchStartedAt,
          endedAt: new Date().toISOString(),
        });
      }
    }

    void this.syncMetadata();
  }

  private areAllPlayersReady(): boolean {
    let allReady = true;
    this.state.players.forEach((player) => {
      if (!player.isReady) {
        allReady = false;
      }
    });
    return allReady;
  }

  private handleStartMatch(client: Client): void {
    if (client.sessionId !== this.state.hostSessionId) return;
    if (this.state.phase !== 'lobby') return;
    if (!this.areAllPlayersReady()) return;

    const host = this.state.players.get(client.sessionId);
    this.state.phase = 'countdown';
    this.countdownRemainingMs = GAME_CONSTANTS.MATCH_COUNTDOWN_SECONDS * 1000;
    this.state.countdownSeconds = GAME_CONSTANTS.MATCH_COUNTDOWN_SECONDS;
    this.state.winnerSessionId = '';
    this.matchStartedAt = new Date().toISOString();
    this.clearProjectiles();

    let idx = 0;
    this.state.players.forEach((player) => {
      const spawn = computeSpawnPosition(idx, this.state.arenaSize);
      idx += 1;
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vy = 0;
      player.rotationY = spawn.rotationY;
      player.action = 'idle';
    });

    this.spawnArenaItems();
    this.pushSystemMessage(
      `Match starting in ${GAME_CONSTANTS.MATCH_COUNTDOWN_SECONDS}... (started by ${host?.name ?? 'the host'})`
    );
    void this.lock();
    void this.syncMetadata();
  }

  private handleResetMatch(client: Client): void {
    if (client.sessionId !== this.state.hostSessionId) return;

    this.state.phase = 'lobby';
    this.countdownRemainingMs = 0;
    this.state.countdownSeconds = 0;
    this.state.winnerSessionId = '';
    this.actionLockUntil.clear();
    this.lastAttackAt.clear();
    this.chargingPlayers.clear();
    this.chargingStartedAt.clear();
    this.clearProjectiles();

    let idx = 0;
    this.state.players.forEach((player) => {
      const spawn = computeSpawnPosition(idx, this.state.arenaSize);
      idx += 1;
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.vy = 0;
      player.rotationY = spawn.rotationY;
      player.health = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
      player.maxHealth = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
      player.kills = 0;
      player.isAlive = true;
      player.isReady = false;
      player.weapon = 'unarmed';
      player.action = 'idle';
      player.equipment.applyDefaults();
      player.inventory.clear();
    });

    this.spawnArenaItems();
    this.state.structures.clear();
    this.pushSystemMessage('Match reset by host.');
    void this.unlock();
    void this.syncMetadata();
  }

  private handlePlaceStructure(client: Client, payload: unknown): void {
    if (this.state.phase !== 'playing') return;
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (this.state.structures.size >= BUILDER_CONSTANTS.MAX_STRUCTURES_PER_ROOM) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as Partial<PlaceStructurePayload>;
    if (!isValidBuildableId(data.buildableId)) return;
    if (
      typeof data.x !== 'number' ||
      !Number.isFinite(data.x) ||
      typeof data.z !== 'number' ||
      !Number.isFinite(data.z) ||
      typeof data.rotationY !== 'number' ||
      !Number.isFinite(data.rotationY)
    ) {
      return;
    }

    const def = getBuildableDefinition(data.buildableId);
    if (!def) return;

    const rotationY = normalizeYaw(data.rotationY);
    const clamped = clampPlacementToArena(
      def,
      data.x,
      data.z,
      rotationY,
      this.state.arenaSize
    );
    const roundedX = Number(clamped.x.toFixed(3));
    const roundedZ = Number(clamped.z.toFixed(3));
    const existingStructures = this.toStructureSnapshotList();

    if (hasStructureOverlap(def, roundedX, roundedZ, rotationY, existingStructures)) {
      return;
    }
    if (
      doesStructureOverlapAnyCircle(
        def,
        roundedX,
        roundedZ,
        rotationY,
        this.toAlivePlayerCircles()
      )
    ) {
      return;
    }

    const structure = new PlacedStructureState();
    structure.id = `struct-${this.nextStructureSeq++}`;
    structure.buildableId = def.id;
    structure.x = roundedX;
    structure.y = 0;
    structure.z = roundedZ;
    structure.rotationY = Number(rotationY.toFixed(4));
    structure.ownerSessionId = client.sessionId;
    structure.createdAt = Date.now();
    this.state.structures.set(structure.id, structure);
  }

  private handleUpdateStructure(client: Client, payload: unknown): void {
    if (this.state.phase !== 'playing') return;
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as Partial<UpdateStructurePayload>;
    if (typeof data.id !== 'string' || !data.id) return;
    const existing = this.state.structures.get(data.id);
    if (!existing) return;

    if (
      typeof data.x !== 'number' ||
      !Number.isFinite(data.x) ||
      typeof data.z !== 'number' ||
      !Number.isFinite(data.z) ||
      typeof data.rotationY !== 'number' ||
      !Number.isFinite(data.rotationY)
    ) {
      return;
    }

    const def = getBuildableDefinition(existing.buildableId);
    if (!def) return;

    const rotationY = normalizeYaw(data.rotationY);
    const clamped = clampPlacementToArena(
      def,
      data.x,
      data.z,
      rotationY,
      this.state.arenaSize
    );
    const roundedX = Number(clamped.x.toFixed(3));
    const roundedZ = Number(clamped.z.toFixed(3));
    const existingStructures = this.toStructureSnapshotList();

    if (
      hasStructureOverlap(
        def,
        roundedX,
        roundedZ,
        rotationY,
        existingStructures,
        existing.id
      )
    ) {
      return;
    }
    if (
      doesStructureOverlapAnyCircle(
        def,
        roundedX,
        roundedZ,
        rotationY,
        this.toAlivePlayerCircles()
      )
    ) {
      return;
    }

    existing.x = roundedX;
    existing.z = roundedZ;
    existing.rotationY = Number(rotationY.toFixed(4));
  }

  private handleRemoveStructure(client: Client, payload: unknown): void {
    if (this.state.phase !== 'playing') return;
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as Partial<RemoveStructurePayload>;
    if (typeof data.id !== 'string' || !data.id) return;
    this.state.structures.delete(data.id);
  }

  private handleClearStructures(client: Client): void {
    if (this.state.phase !== 'playing') return;
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    this.state.structures.clear();
  }

  private handleChatMessage(client: Client, payload: unknown): void {
    const text = extractChatText(payload);
    if (!text) return;

    const sender = this.state.players.get(client.sessionId);
    this.appendChatMessage(client.sessionId, sender?.name ?? 'Unknown', text);
  }

  private pushSystemMessage(text: string): void {
    this.appendChatMessage('system', 'System', text);
  }

  private appendChatMessage(
    senderSessionId: string,
    senderName: string,
    text: string
  ): void {
    const msg = new ChatMessageState();
    msg.id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    msg.senderSessionId = senderSessionId;
    msg.senderName = senderName;
    msg.text = text;
    msg.timestamp = Date.now();
    this.state.messages.push(msg);

    if (this.state.messages.length > MAX_CHAT_HISTORY) {
      this.state.messages.shift();
    }
  }

  private async syncMetadata(): Promise<void> {
    const host = this.state.hostSessionId
      ? this.state.players.get(this.state.hostSessionId)
      : undefined;

    await this.setMetadata({
      lobbyName: this.state.lobbyName,
      phase: this.state.phase,
      hostName: host?.name ?? 'Open',
      maxPlayers: this.state.maxPlayers,
      createdAt: this.createdAt,
    });
  }
}
