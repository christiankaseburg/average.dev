import { useCallback, useEffect, useReducer, useRef, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ALL_EQUIPMENT_SLOTS,
  COMBAT_CONSTANTS,
  DEFAULT_GAME_TYPE,
  GAME_CONSTANTS,
  MESSAGE_TYPES,
  ZOMBIE_DEFENSE_CONSTANTS,
  createDefaultLoadout,
  createEmptyResources,
  hasLootableGear,
  isValidGameType,
  isValidNpcType,
  type ArenaItemKind,
  type ArenaItemSnapshot,
  type AttackPayload,
  type ChatMessagePayload,
  type DropItemPayload,
  type EquipLoadoutPayload,
  type EquipmentLoadout,
  type EquipmentSlot,
  type GameType,
  type GearSlotId,
  type InventoryItem,
  type LootPlayerPayload,
  type MatchPhase,
  type NpcAction,
  type NpcSnapshot,
  type NpcTargetKind,
  type NpcType,
  type PickupVisualType,
  type PlaceStructurePayload,
  type PlacedStructureSnapshot,
  type PlayerInputPayload,
  type PlayerResources,
  type PlayerSnapshot,
  type PlaygroundActionPayload,
  type ProjectileKind,
  type ProjectileSnapshot,
  type RemoveStructurePayload,
  type ResourceNodeSnapshot,
  type ResourceType,
  type SetGameSettingsPayload,
  type SetReadyPayload,
  type SpawnPlaygroundItemPayload,
  type SpawnPlaygroundNpcPayload,
  type UpdateStructurePayload,
  type WavePhase,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import {
  persistPlayerName,
  useGameSession,
} from '../context/GameSessionContext';
import { joinLobbyById } from '../network/colyseusClient';

interface RawInventoryItemState {
  id?: string;
  kind?: ArenaItemKind;
  label?: string;
  weapon?: string;
  slot?: string;
  visualType?: string;
}

interface RawPlayerState {
  sessionId?: string;
  name?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  health?: number;
  maxHealth?: number;
  kills?: number;
  isAlive?: boolean;
  weapon?: WeaponType;
  action?: PlayerSnapshot['action'];
  attackSeq?: number;
  isHost?: boolean;
  isReady?: boolean;
  assetsLoaded?: boolean;
  equipment?: Partial<EquipmentLoadout>;
  inventory?: Iterable<RawInventoryItemState>;
  resources?: Partial<PlayerResources>;
}

interface RawResourceNodeState {
  id?: string;
  resourceType?: ResourceType;
  label?: string;
  x?: number;
  z?: number;
  remaining?: number;
  maxAmount?: number;
}

interface RawNpcState {
  id?: string;
  npcType?: NpcType;
  label?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  health?: number;
  maxHealth?: number;
  isAlive?: boolean;
  action?: NpcAction;
  attackSeq?: number;
  targetKind?: NpcTargetKind;
}

interface RawArenaItemState {
  id?: string;
  kind?: ArenaItemKind;
  label?: string;
  weapon?: string;
  slot?: string;
  visualType?: string;
  x?: number;
  z?: number;
}

interface RawProjectileState {
  id?: string;
  ownerSessionId?: string;
  kind?: ProjectileKind;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
}

interface RawPlacedStructureState {
  id?: string;
  buildableId?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  ownerSessionId?: string;
  createdAt?: number;
  health?: number;
  maxHealth?: number;
}

interface RawChatMessageState {
  id?: string;
  senderSessionId?: string;
  senderName?: string;
  text?: string;
  timestamp?: number;
}

interface RawBattleRoyaleState {
  lobbyName?: string;
  gameType?: string;
  phase?: MatchPhase;
  countdownSeconds?: number;
  waveNumber?: number;
  wavePhase?: WavePhase;
  waveTimerSeconds?: number;
  zombiesRemaining?: number;
  hostSessionId?: string;
  winnerSessionId?: string;
  maxPlayers?: number;
  arenaSize?: number;
  players?: Map<string, RawPlayerState> | Record<string, RawPlayerState>;
  items?: Map<string, RawArenaItemState> | Record<string, RawArenaItemState>;
  projectiles?: Map<string, RawProjectileState> | Record<string, RawProjectileState>;
  structures?: Map<string, RawPlacedStructureState> | Record<string, RawPlacedStructureState>;
  resourceNodes?: Map<string, RawResourceNodeState> | Record<string, RawResourceNodeState>;
  npcs?: Map<string, RawNpcState> | Record<string, RawNpcState>;
  messages?: Iterable<RawChatMessageState>;
}

interface RoomSnapshotState {
  lobbyName: string;
  gameType: GameType;
  phase: MatchPhase;
  countdownSeconds: number;
  waveNumber: number;
  wavePhase: WavePhase;
  waveTimerSeconds: number;
  zombiesRemaining: number;
  hostSessionId: string;
  winnerSessionId: string;
  maxPlayers: number;
  arenaSize: number;
  players: PlayerSnapshot[];
  items: ArenaItemSnapshot[];
  nearbyPickup: ArenaItemSnapshot | null;
  nearbyLootablePlayer: PlayerSnapshot | null;
  nearbyResourceNode: ResourceNodeSnapshot | null;
  projectiles: ProjectileSnapshot[];
  structures: PlacedStructureSnapshot[];
  resourceNodes: ResourceNodeSnapshot[];
  npcs: NpcSnapshot[];
  messages: ChatMessagePayload[];
  disconnectedMessage: string | null;
  isRejoining: boolean;
  rejoinError: string | null;
}

type RoomSnapshotAction =
  | {
      type: 'STATE_SYNCED';
      payload: Omit<
        RoomSnapshotState,
        'disconnectedMessage' | 'isRejoining' | 'rejoinError'
      >;
    }
  | { type: 'DISCONNECTED'; payload: string }
  | { type: 'REJOIN_STARTED' }
  | { type: 'REJOIN_SUCCEEDED' }
  | { type: 'REJOIN_FAILED'; payload: string };

const initialSnapshotState: RoomSnapshotState = {
  lobbyName: 'Barrowfolk Arena',
  gameType: DEFAULT_GAME_TYPE,
  phase: 'lobby',
  countdownSeconds: 0,
  waveNumber: 0,
  wavePhase: 'prep',
  waveTimerSeconds: 0,
  zombiesRemaining: 0,
  hostSessionId: '',
  winnerSessionId: '',
  maxPlayers: GAME_CONSTANTS.MAX_PLAYERS_DEFAULT,
  arenaSize: GAME_CONSTANTS.ARENA_SIZE,
  players: [],
  items: [],
  nearbyPickup: null,
  nearbyLootablePlayer: null,
  nearbyResourceNode: null,
  projectiles: [],
  structures: [],
  resourceNodes: [],
  npcs: [],
  messages: [],
  disconnectedMessage: null,
  isRejoining: false,
  rejoinError: null,
};

function roomSnapshotReducer(
  state: RoomSnapshotState,
  action: RoomSnapshotAction
): RoomSnapshotState {
  switch (action.type) {
    case 'STATE_SYNCED':
      return {
        ...state,
        ...action.payload,
        disconnectedMessage: null,
        rejoinError: null,
      };
    case 'DISCONNECTED':
      return { ...state, disconnectedMessage: action.payload };
    case 'REJOIN_STARTED':
      return { ...state, isRejoining: true, rejoinError: null };
    case 'REJOIN_SUCCEEDED':
      return {
        ...state,
        isRejoining: false,
        rejoinError: null,
        disconnectedMessage: null,
      };
    case 'REJOIN_FAILED':
      return { ...state, isRejoining: false, rejoinError: action.payload };
    default:
      return state;
  }
}

function extractEquipment(raw: Partial<EquipmentLoadout> | undefined): EquipmentLoadout {
  if (!raw) return createDefaultLoadout();
  return {
    quiver: Boolean(raw.quiver),
    helm: Boolean(raw.helm),
    cape: Boolean(raw.cape),
    bodyArmor: Boolean(raw.bodyArmor),
    legArmor: Boolean(raw.legArmor),
    shirt: Boolean(raw.shirt),
    pants: Boolean(raw.pants),
    shoes: Boolean(raw.shoes),
    belt: Boolean(raw.belt),
  };
}

function extractInventory(raw: Iterable<RawInventoryItemState> | undefined): InventoryItem[] {
  if (!raw) return [];
  const items: InventoryItem[] = [];
  for (const entry of raw) {
    if (!entry) continue;
    items.push({
      id: entry.id ?? `inv-${items.length}`,
      kind: entry.kind ?? 'weapon',
      label: entry.label ?? 'Item',
      weapon: entry.weapon ? (entry.weapon as WeaponType) : undefined,
      slot: entry.slot ? (entry.slot as EquipmentSlot) : undefined,
      visualType: (entry.visualType === 'orb' ? 'orb' : 'model') as PickupVisualType,
    });
  }
  return items;
}

function extractPlayers(rawPlayers: RawBattleRoyaleState['players']): PlayerSnapshot[] {
  if (!rawPlayers) return [];
  const entries: RawPlayerState[] = [];

  if (typeof (rawPlayers as Map<string, RawPlayerState>).forEach === 'function') {
    (rawPlayers as Map<string, RawPlayerState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawPlayers)) {
      if (value) entries.push(value);
    }
  }

  return entries
    .map((p): PlayerSnapshot => ({
      sessionId: p.sessionId ?? '',
      name: p.name ?? 'Wanderer',
      x: p.x ?? 0,
      y: p.y ?? 0,
      z: p.z ?? 0,
      rotationY: p.rotationY ?? 0,
      health: p.health ?? GAME_CONSTANTS.DEFAULT_MAX_HEALTH,
      maxHealth: p.maxHealth ?? GAME_CONSTANTS.DEFAULT_MAX_HEALTH,
      kills: p.kills ?? 0,
      isAlive: p.isAlive ?? true,
      weapon: p.weapon ?? 'unarmed',
      action: p.action ?? 'idle',
      attackSeq: p.attackSeq ?? 0,
      isHost: Boolean(p.isHost),
      isReady: Boolean(p.isReady),
      assetsLoaded: Boolean(p.assetsLoaded),
      equipment: extractEquipment(p.equipment),
      inventory: extractInventory(p.inventory),
      resources: p.resources
        ? { wood: p.resources.wood ?? 0, stone: p.resources.stone ?? 0 }
        : createEmptyResources(),
    }))
    .sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function extractItems(rawItems: RawBattleRoyaleState['items']): ArenaItemSnapshot[] {
  if (!rawItems) return [];
  const entries: RawArenaItemState[] = [];

  if (typeof (rawItems as Map<string, RawArenaItemState>).forEach === 'function') {
    (rawItems as Map<string, RawArenaItemState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawItems)) {
      if (value) entries.push(value);
    }
  }

  return entries.map((item) => ({
    id: item.id ?? '',
    kind: item.kind ?? 'weapon',
    label: item.label ?? 'Item',
    weapon: item.weapon ? (item.weapon as WeaponType) : undefined,
    slot: item.slot ? (item.slot as EquipmentSlot) : undefined,
    visualType: (item.visualType === 'orb' ? 'orb' : 'model') as PickupVisualType,
    x: item.x ?? 0,
    z: item.z ?? 0,
  }));
}

function extractProjectiles(
  rawProjectiles: RawBattleRoyaleState['projectiles']
): ProjectileSnapshot[] {
  if (!rawProjectiles) return [];
  const entries: RawProjectileState[] = [];

  if (typeof (rawProjectiles as Map<string, RawProjectileState>).forEach === 'function') {
    (rawProjectiles as Map<string, RawProjectileState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawProjectiles)) {
      if (value) entries.push(value);
    }
  }

  return entries.map((proj) => ({
    id: proj.id ?? '',
    ownerSessionId: proj.ownerSessionId ?? '',
    kind: proj.kind ?? 'arrow',
    x: proj.x ?? 0,
    y: proj.y ?? 1.35,
    z: proj.z ?? 0,
    rotationY: proj.rotationY ?? 0,
  }));
}

function extractStructures(
  rawStructures: RawBattleRoyaleState['structures']
): PlacedStructureSnapshot[] {
  if (!rawStructures) return [];
  const entries: RawPlacedStructureState[] = [];

  if (typeof (rawStructures as Map<string, RawPlacedStructureState>).forEach === 'function') {
    (rawStructures as Map<string, RawPlacedStructureState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawStructures)) {
      if (value) entries.push(value);
    }
  }

  return entries
    .map((s) => ({
      id: s.id ?? '',
      buildableId: s.buildableId ?? '',
      x: s.x ?? 0,
      y: s.y ?? 0,
      z: s.z ?? 0,
      rotationY: s.rotationY ?? 0,
      ownerSessionId: s.ownerSessionId ?? '',
      createdAt: s.createdAt ?? 0,
      health: s.health ?? 100,
      maxHealth: s.maxHealth ?? 100,
    }))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

function extractResourceNodes(
  rawNodes: RawBattleRoyaleState['resourceNodes']
): ResourceNodeSnapshot[] {
  if (!rawNodes) return [];
  const entries: RawResourceNodeState[] = [];
  if (typeof (rawNodes as Map<string, RawResourceNodeState>).forEach === 'function') {
    (rawNodes as Map<string, RawResourceNodeState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawNodes)) {
      if (value) entries.push(value);
    }
  }
  return entries.map((n) => ({
    id: n.id ?? '',
    resourceType: n.resourceType === 'stone' ? 'stone' : 'wood',
    label: n.label ?? (n.resourceType === 'stone' ? 'Stone Boulder' : 'Timber Tree'),
    x: n.x ?? 0,
    z: n.z ?? 0,
    remaining: n.remaining ?? 0,
    maxAmount: n.maxAmount ?? 0,
  }));
}

function extractNpcs(rawNpcs: RawBattleRoyaleState['npcs']): NpcSnapshot[] {
  if (!rawNpcs) return [];
  const entries: RawNpcState[] = [];
  if (typeof (rawNpcs as Map<string, RawNpcState>).forEach === 'function') {
    (rawNpcs as Map<string, RawNpcState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawNpcs)) {
      if (value) entries.push(value);
    }
  }
  return entries.map((n) => ({
    id: n.id ?? '',
    npcType: isValidNpcType(n.npcType) ? n.npcType : 'harpy_creep',
    label: n.label ?? 'Harpy Creep',
    x: n.x ?? 0,
    y: n.y ?? 0,
    z: n.z ?? 0,
    rotationY: n.rotationY ?? 0,
    health: n.health ?? 0,
    maxHealth: n.maxHealth ?? 1,
    isAlive: n.isAlive ?? true,
    action: n.action ?? 'idle',
    attackSeq: n.attackSeq ?? 0,
    targetKind: n.targetKind ?? 'none',
  }));
}

function findClosestResourceNode(
  localPlayer: PlayerSnapshot | undefined,
  nodes: ResourceNodeSnapshot[]
): ResourceNodeSnapshot | null {
  if (!localPlayer || !localPlayer.isAlive) return null;
  let closest: ResourceNodeSnapshot | null = null;
  let closestDist: number = ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE;

  for (const node of nodes) {
    if (node.remaining <= 0) continue;
    const dist = Math.hypot(node.x - localPlayer.x, node.z - localPlayer.z);
    if (dist <= closestDist) {
      closest = node;
      closestDist = dist;
    }
  }
  return closest;
}

function extractMessages(rawMessages: RawBattleRoyaleState['messages']): ChatMessagePayload[] {
  if (!rawMessages) return [];
  const result: ChatMessagePayload[] = [];
  for (const msg of rawMessages) {
    if (!msg) continue;
    result.push({
      id: msg.id ?? `${msg.timestamp ?? 0}-${result.length}`,
      senderSessionId: msg.senderSessionId ?? 'unknown',
      senderName: msg.senderName ?? 'Unknown',
      text: msg.text ?? '',
      timestamp: msg.timestamp ?? 0,
    });
  }
  return result;
}

function computeEquipMask(eq: EquipmentLoadout): string {
  let mask = '';
  for (const slot of ALL_EQUIPMENT_SLOTS) {
    mask += eq[slot] ? '1' : '0';
  }
  return mask;
}

function findClosestPickup(
  localPlayer: PlayerSnapshot | undefined,
  items: ArenaItemSnapshot[]
): ArenaItemSnapshot | null {
  if (!localPlayer || !localPlayer.isAlive) return null;
  let closest: ArenaItemSnapshot | null = null;
  let closestDist: number = COMBAT_CONSTANTS.PICKUP_RADIUS;

  for (const item of items) {
    const dist = Math.hypot(item.x - localPlayer.x, item.z - localPlayer.z);
    if (dist <= closestDist) {
      closest = item;
      closestDist = dist;
    }
  }
  return closest;
}

function findClosestLootablePlayer(
  localPlayer: PlayerSnapshot | undefined,
  players: PlayerSnapshot[]
): PlayerSnapshot | null {
  if (!localPlayer || !localPlayer.isAlive) return null;
  let closestWithLoot: PlayerSnapshot | null = null;
  let closestWithLootDist: number = COMBAT_CONSTANTS.LOOT_CORPSE_RADIUS;
  let closestEmpty: PlayerSnapshot | null = null;
  let closestEmptyDist: number = COMBAT_CONSTANTS.LOOT_CORPSE_RADIUS;

  for (const candidate of players) {
    if (candidate.isAlive || candidate.sessionId === localPlayer.sessionId) continue;
    const dist = Math.hypot(candidate.x - localPlayer.x, candidate.z - localPlayer.z);
    if (dist > COMBAT_CONSTANTS.LOOT_CORPSE_RADIUS) continue;

    if (hasLootableGear(candidate)) {
      if (dist <= closestWithLootDist) {
        closestWithLoot = candidate;
        closestWithLootDist = dist;
      }
    } else if (dist <= closestEmptyDist) {
      closestEmpty = candidate;
      closestEmptyDist = dist;
    }
  }

  return closestWithLoot ?? closestEmpty;
}

function computeHudSignature(
  lobbyName: string,
  gameType: GameType,
  phase: MatchPhase,
  countdownSeconds: number,
  waveNumber: number,
  wavePhase: WavePhase,
  waveTimerSeconds: number,
  zombiesRemaining: number,
  hostSessionId: string,
  winnerSessionId: string,
  maxPlayers: number,
  arenaSize: number,
  players: PlayerSnapshot[],
  items: ArenaItemSnapshot[],
  nearbyPickupId: string,
  nearbyLootSessionId: string,
  nearbyResourceId: string,
  projectiles: ProjectileSnapshot[],
  structures: PlacedStructureSnapshot[],
  resourceNodes: ResourceNodeSnapshot[],
  npcs: NpcSnapshot[],
  messages: ChatMessagePayload[]
): string {
  const rosterSig = players
    .map(
      (p) =>
        `${p.sessionId}:${p.name}:${p.isHost ? 1 : 0}:${p.isReady ? 1 : 0}:${p.assetsLoaded ? 1 : 0}:${p.health}:${p.isAlive ? 1 : 0}:${p.kills}:${p.weapon}:${p.resources.wood}/${p.resources.stone}:${computeEquipMask(p.equipment)}:${p.inventory.map((i) => i.id).join('+')}`
    )
    .join(',');
  const itemsSig = items.map((i) => i.id).sort().join(',');
  const projSig = projectiles.map((p) => p.id).sort().join(',');
  const structSig = structures
    .map((s) => `${s.id}:${s.x.toFixed(2)}:${s.z.toFixed(2)}:${s.rotationY.toFixed(3)}:${s.health}`)
    .join(',');
  const resSig = resourceNodes.map((n) => `${n.id}:${n.remaining}`).join(',');
  const npcSig = npcs.map((n) => `${n.id}:${n.isAlive ? 1 : 0}`).join(',');
  const lastMsgId = messages.length > 0 ? messages[messages.length - 1].id : '';
  return `${lobbyName}|${gameType}|${phase}|${countdownSeconds}|${waveNumber}:${wavePhase}:${waveTimerSeconds}:${zombiesRemaining}|${hostSessionId}|${winnerSessionId}|${maxPlayers}|${arenaSize}|${rosterSig}|${itemsSig}|${nearbyPickupId}|${nearbyLootSessionId}|${nearbyResourceId}|${projSig}|${structSig}|${resSig}|${npcSig}|${messages.length}:${lastMsgId}`;
}

export interface UseGameRoomResult extends RoomSnapshotState {
  roomId: string;
  localSessionId: string;
  localPlayer: PlayerSnapshot | null;
  isHost: boolean;
  isConnected: boolean;
  savedPlayerName: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  projectilesRef: RefObject<Map<string, ProjectileSnapshot>>;
  npcsRef: RefObject<Map<string, NpcSnapshot>>;
  sendChatMessage: (text: string) => void;
  sendPlayerInput: (input: PlayerInputPayload) => void;
  setReadyState: (payload: SetReadyPayload) => void;
  setGameSettings: (payload: SetGameSettingsPayload) => void;
  kickPlayer: (targetSessionId: string) => void;
  startWaveEarly: () => void;
  harvestResource: (nodeId?: string, phase?: 'start' | 'stop') => void;
  equipLoadout: (payload: EquipLoadoutPayload) => void;
  equipFromInventory: (itemId: string) => void;
  unequipSlot: (slot: GearSlotId) => void;
  dropItem: (payload: DropItemPayload) => void;
  pickupItem: (itemId?: string) => void;
  lootPlayer: (payload: LootPlayerPayload) => void;
  sendAttack: (payload?: AttackPayload) => void;
  placeStructure: (payload: PlaceStructurePayload) => void;
  updateStructure: (payload: UpdateStructurePayload) => void;
  removeStructure: (payload: RemoveStructurePayload) => void;
  clearStructures: () => void;
  spawnPlaygroundNpc: (payload: SpawnPlaygroundNpcPayload) => void;
  spawnPlaygroundItem: (payload: SpawnPlaygroundItemPayload) => void;
  triggerPlaygroundAction: (payload: PlaygroundActionPayload) => void;
  startMatch: () => void;
  resetMatch: () => void;
  leaveRoom: () => Promise<void>;
  rejoinWithName: (name: string) => Promise<void>;
  backToLobbies: () => void;
}

export function useGameRoom(roomIdParam: string | undefined): UseGameRoomResult {
  const { state: session, dispatch: sessionDispatch } = useGameSession();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(roomSnapshotReducer, initialSnapshotState);
  const intentionalLeaveRef = useRef(false);
  const playersRef = useRef<Map<string, PlayerSnapshot>>(new Map());
  const projectilesRef = useRef<Map<string, ProjectileSnapshot>>(new Map());
  const npcsRef = useRef<Map<string, NpcSnapshot>>(new Map());
  const hudSignatureRef = useRef('');

  const roomId = roomIdParam ?? '';
  const activeRoom =
    session.activeRoom && (!roomId || session.activeRoom.roomId === roomId)
      ? session.activeRoom
      : null;

  useEffect(() => {
    if (!activeRoom) {
      playersRef.current = new Map();
      projectilesRef.current = new Map();
      npcsRef.current = new Map();
      hudSignatureRef.current = '';
      return;
    }

    intentionalLeaveRef.current = false;

    const syncFromState = (rawState: RawBattleRoyaleState | undefined): void => {
      if (!rawState) return;

      const players = extractPlayers(rawState.players);
      const nextPlayersMap = new Map<string, PlayerSnapshot>();
      for (const player of players) {
        nextPlayersMap.set(player.sessionId, player);
      }
      playersRef.current = nextPlayersMap;

      const projectiles = extractProjectiles(rawState.projectiles);
      const nextProjMap = new Map<string, ProjectileSnapshot>();
      for (const proj of projectiles) {
        nextProjMap.set(proj.id, proj);
      }
      projectilesRef.current = nextProjMap;

      const npcs = extractNpcs(rawState.npcs);
      const nextNpcMap = new Map<string, NpcSnapshot>();
      for (const npc of npcs) {
        nextNpcMap.set(npc.id, npc);
      }
      npcsRef.current = nextNpcMap;

      const lobbyName = rawState.lobbyName ?? 'Barrowfolk Arena';
      const gameType: GameType = isValidGameType(rawState.gameType)
        ? rawState.gameType
        : DEFAULT_GAME_TYPE;
      const phase = rawState.phase ?? 'lobby';
      const countdownSeconds = rawState.countdownSeconds ?? 0;
      const waveNumber = rawState.waveNumber ?? 0;
      const wavePhase: WavePhase = rawState.wavePhase === 'combat' ? 'combat' : 'prep';
      const waveTimerSeconds = rawState.waveTimerSeconds ?? 0;
      const zombiesRemaining = rawState.zombiesRemaining ?? 0;
      const hostSessionId = rawState.hostSessionId ?? '';
      const winnerSessionId = rawState.winnerSessionId ?? '';
      const maxPlayers = rawState.maxPlayers ?? GAME_CONSTANTS.MAX_PLAYERS_DEFAULT;
      const arenaSize = rawState.arenaSize ?? GAME_CONSTANTS.ARENA_SIZE;
      const items = extractItems(rawState.items);
      const structures = extractStructures(rawState.structures);
      const resourceNodes = extractResourceNodes(rawState.resourceNodes);
      const messages = extractMessages(rawState.messages);
      const localSnapshot = nextPlayersMap.get(activeRoom.sessionId);
      const nearbyPickup =
        phase === 'playing' ? findClosestPickup(localSnapshot, items) : null;
      const nearbyLootablePlayer =
        phase === 'playing' || phase === 'ended'
          ? findClosestLootablePlayer(localSnapshot, players)
          : null;
      const nearbyResourceNode =
        phase === 'playing' ? findClosestResourceNode(localSnapshot, resourceNodes) : null;

      // Avoid re-rendering React HUD on position-only 30Hz movement/arrow/NPC ticks.
      const nextSignature = computeHudSignature(
        lobbyName,
        gameType,
        phase,
        countdownSeconds,
        waveNumber,
        wavePhase,
        waveTimerSeconds,
        zombiesRemaining,
        hostSessionId,
        winnerSessionId,
        maxPlayers,
        arenaSize,
        players,
        items,
        nearbyPickup?.id ?? '',
        nearbyLootablePlayer?.sessionId ?? '',
        nearbyResourceNode?.id ?? '',
        projectiles,
        structures,
        resourceNodes,
        npcs,
        messages
      );
      if (nextSignature === hudSignatureRef.current) return;
      hudSignatureRef.current = nextSignature;

      dispatch({
        type: 'STATE_SYNCED',
        payload: {
          lobbyName,
          gameType,
          phase,
          countdownSeconds,
          waveNumber,
          wavePhase,
          waveTimerSeconds,
          zombiesRemaining,
          hostSessionId,
          winnerSessionId,
          maxPlayers,
          arenaSize,
          players,
          items,
          nearbyPickup,
          nearbyLootablePlayer,
          nearbyResourceNode,
          projectiles,
          structures,
          resourceNodes,
          npcs,
          messages,
        },
      });
    };

    syncFromState(activeRoom.state as RawBattleRoyaleState | undefined);

    const handleStateChange = (nextState: RawBattleRoyaleState): void => {
      syncFromState(nextState);
    };

    const handleLeave = (code: number): void => {
      if (intentionalLeaveRef.current) return;
      dispatch({
        type: 'DISCONNECTED',
        payload: `Disconnected from lobby (code ${code}).`,
      });
      sessionDispatch({ type: 'ROOM_LEFT' });
    };

    activeRoom.onStateChange(handleStateChange);
    activeRoom.onLeave(handleLeave);

    return () => {
      // Do NOT call activeRoom.leave() here — React 19 StrictMode mounts/unmounts effects in dev.
      activeRoom.onStateChange.remove(handleStateChange);
      activeRoom.onLeave.remove(handleLeave);
    };
  }, [activeRoom, sessionDispatch]);

  const sendChatMessage = useCallback(
    (text: string) => {
      if (!activeRoom) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      activeRoom.send(MESSAGE_TYPES.CHAT, trimmed);
    },
    [activeRoom]
  );

  const sendPlayerInput = useCallback(
    (input: PlayerInputPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.PLAYER_INPUT, input);
    },
    [activeRoom]
  );

  const setReadyState = useCallback(
    (payload: SetReadyPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.SET_READY, payload);
    },
    [activeRoom]
  );

  const setGameSettings = useCallback(
    (payload: SetGameSettingsPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.SET_GAME_SETTINGS, payload);
    },
    [activeRoom]
  );

  const kickPlayer = useCallback(
    (targetSessionId: string) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.KICK_PLAYER, { targetSessionId });
    },
    [activeRoom]
  );

  const startWaveEarly = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.START_WAVE_EARLY);
  }, [activeRoom]);

  const harvestResource = useCallback(
    (nodeId?: string, phase?: 'start' | 'stop') => {
      if (!activeRoom) return;
      const payload: { nodeId?: string; phase?: 'start' | 'stop' } = {};
      if (nodeId) payload.nodeId = nodeId;
      if (phase) payload.phase = phase;
      activeRoom.send(MESSAGE_TYPES.HARVEST_RESOURCE, payload);
    },
    [activeRoom]
  );

  const equipLoadout = useCallback(
    (payload: EquipLoadoutPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.EQUIP_LOADOUT, payload);
    },
    [activeRoom]
  );

  const equipFromInventory = useCallback(
    (itemId: string) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.EQUIP_FROM_INVENTORY, { itemId });
    },
    [activeRoom]
  );

  const unequipSlot = useCallback(
    (slot: GearSlotId) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.UNEQUIP_SLOT, { slot });
    },
    [activeRoom]
  );

  const dropItem = useCallback(
    (payload: DropItemPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.DROP_ITEM, payload);
    },
    [activeRoom]
  );

  const pickupItem = useCallback(
    (itemId?: string) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.PICKUP_ITEM, itemId ? { itemId } : {});
    },
    [activeRoom]
  );

  const lootPlayer = useCallback(
    (payload: LootPlayerPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.LOOT_PLAYER, payload);
    },
    [activeRoom]
  );

  const sendAttack = useCallback(
    (payload: AttackPayload = { phase: 'start' }) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.ATTACK, payload);
    },
    [activeRoom]
  );

  const placeStructure = useCallback(
    (payload: PlaceStructurePayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.PLACE_STRUCTURE, payload);
    },
    [activeRoom]
  );

  const updateStructure = useCallback(
    (payload: UpdateStructurePayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.UPDATE_STRUCTURE, payload);
    },
    [activeRoom]
  );

  const removeStructure = useCallback(
    (payload: RemoveStructurePayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.REMOVE_STRUCTURE, payload);
    },
    [activeRoom]
  );

  const clearStructures = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.CLEAR_STRUCTURES);
  }, [activeRoom]);

  const spawnPlaygroundNpc = useCallback(
    (payload: SpawnPlaygroundNpcPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.SPAWN_PLAYGROUND_NPC, payload);
    },
    [activeRoom]
  );

  const spawnPlaygroundItem = useCallback(
    (payload: SpawnPlaygroundItemPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.SPAWN_PLAYGROUND_ITEM, payload);
    },
    [activeRoom]
  );

  const triggerPlaygroundAction = useCallback(
    (payload: PlaygroundActionPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.PLAYGROUND_ACTION, payload);
    },
    [activeRoom]
  );

  const startMatch = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.START_MATCH);
  }, [activeRoom]);

  const resetMatch = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.RESET_MATCH);
  }, [activeRoom]);

  const leaveRoom = useCallback(async () => {
    intentionalLeaveRef.current = true;
    if (activeRoom) {
      try {
        await activeRoom.leave();
      } catch {
        // Ignore errors when leaving an already-closed room.
      }
    }
    sessionDispatch({ type: 'ROOM_LEFT' });
    navigate('/');
  }, [activeRoom, navigate, sessionDispatch]);

  const rejoinWithName = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!roomId) {
        dispatch({ type: 'REJOIN_FAILED', payload: 'Missing lobby room ID.' });
        return;
      }
      if (!trimmed) {
        dispatch({ type: 'REJOIN_FAILED', payload: 'Enter your fighter name to join.' });
        return;
      }

      dispatch({ type: 'REJOIN_STARTED' });
      sessionDispatch({ type: 'PLAYER_NAME_CHANGED', payload: trimmed });
      persistPlayerName(trimmed);

      try {
        const room = await joinLobbyById(roomId, { playerName: trimmed });
        sessionDispatch({ type: 'ROOM_JOINED', payload: room });
        dispatch({ type: 'REJOIN_SUCCEEDED' });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unable to join this lobby.';
        dispatch({ type: 'REJOIN_FAILED', payload: message });
      }
    },
    [roomId, sessionDispatch]
  );

  const backToLobbies = useCallback(() => {
    navigate('/');
  }, [navigate]);

  const localSessionId = activeRoom?.sessionId ?? '';
  const localPlayer =
    state.players.find((p) => p.sessionId === localSessionId) ?? null;

  return {
    ...state,
    roomId,
    localSessionId,
    localPlayer,
    isHost: Boolean(localSessionId && localSessionId === state.hostSessionId),
    isConnected: Boolean(activeRoom),
    savedPlayerName: session.playerName,
    playersRef,
    projectilesRef,
    npcsRef,
    sendChatMessage,
    sendPlayerInput,
    setReadyState,
    setGameSettings,
    kickPlayer,
    startWaveEarly,
    harvestResource,
    equipLoadout,
    equipFromInventory,
    unequipSlot,
    dropItem,
    pickupItem,
    lootPlayer,
    sendAttack,
    placeStructure,
    updateStructure,
    removeStructure,
    clearStructures,
    spawnPlaygroundNpc,
    spawnPlaygroundItem,
    triggerPlaygroundAction,
    startMatch,
    resetMatch,
    leaveRoom,
    rejoinWithName,
    backToLobbies,
  };
}
