export type GameType = 'battle_royale' | 'zombie_defense' | 'playground';

export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'ended';

export type WavePhase = 'prep' | 'combat';

export type ResourceType = 'wood' | 'stone';

export type PlayerResources = Record<ResourceType, number>;

export function createEmptyResources(): PlayerResources {
  return { wood: 0, stone: 0 };
}

export type WeaponType = 'unarmed' | 'sword' | 'bow' | 'hatchet' | 'pickaxe';

export type NpcType = 'harpy_creep' | 'minotaur_boss' | 'gorlock_boss';

export type NpcRole = 'creep' | 'boss';

export interface NpcDefinition {
  id: NpcType;
  label: string;
  description: string;
  role: NpcRole;
  targetHeight: number;
  modelUrl: string;
  baseHealth: number;
  baseSpeed: number;
  baseDamage: number;
  attackRange: number;
  attackCooldownMs: number;
  radius: number;
}

export type NpcAction = 'idle' | 'walking' | 'attacking' | 'hurt' | 'dead';

export type NpcTargetKind = 'none' | 'player' | 'structure';

export interface NpcSnapshot {
  id: string;
  npcType: NpcType;
  label: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  health: number;
  maxHealth: number;
  isAlive: boolean;
  action: NpcAction;
  attackSeq: number;
  targetKind: NpcTargetKind;
}

export interface ResourceNodeSnapshot {
  id: string;
  resourceType: ResourceType;
  label: string;
  x: number;
  z: number;
  remaining: number;
  maxAmount: number;
}

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'punch'
  | 'sword'
  | 'chop'
  | 'mine'
  | 'bow_draw'
  | 'bow_release'
  | 'death';

export type EquipmentSlot =
  | 'quiver'
  | 'helm'
  | 'cape'
  | 'bodyArmor'
  | 'legArmor'
  | 'shirt'
  | 'pants'
  | 'shoes'
  | 'belt';

export type GearSlotId = 'weapon' | EquipmentSlot;

export type EquipmentLoadout = Record<EquipmentSlot, boolean>;

export const DEFAULT_COLOR_HEX = '#ffffff';

export interface CharacterColorScheme {
  skin: string;
  slots: Record<EquipmentSlot, string>;
}

export const DEFAULT_CHARACTER_COLORS: Readonly<CharacterColorScheme> = {
  skin: DEFAULT_COLOR_HEX,
  slots: {
    quiver: DEFAULT_COLOR_HEX,
    helm: DEFAULT_COLOR_HEX,
    cape: DEFAULT_COLOR_HEX,
    bodyArmor: DEFAULT_COLOR_HEX,
    legArmor: DEFAULT_COLOR_HEX,
    shirt: DEFAULT_COLOR_HEX,
    pants: DEFAULT_COLOR_HEX,
    shoes: DEFAULT_COLOR_HEX,
    belt: DEFAULT_COLOR_HEX,
  },
};

export function createDefaultCharacterColors(): CharacterColorScheme {
  return {
    skin: DEFAULT_CHARACTER_COLORS.skin,
    slots: { ...DEFAULT_CHARACTER_COLORS.slots },
  };
}

export const DEFAULT_EQUIPMENT_LOADOUT: Readonly<EquipmentLoadout> = {
  quiver: false,
  helm: false,
  cape: false,
  bodyArmor: false,
  legArmor: false,
  shirt: true,
  pants: true,
  shoes: true,
  belt: true,
};

export interface LobbyMetadata {
  lobbyName: string;
  gameType: GameType;
  phase: MatchPhase;
  hostName: string;
  maxPlayers: number;
  createdAt: number;
}

export interface LobbySummary {
  roomId: string;
  lobbyName: string;
  gameType: GameType;
  phase: MatchPhase;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface CreateLobbyOptions {
  lobbyName: string;
  playerName: string;
  gameType?: GameType;
  maxPlayers?: number;
}

export interface SetGameSettingsPayload {
  gameType?: GameType;
  maxPlayers?: number;
}

export interface KickPlayerPayload {
  targetSessionId: string;
}

export interface HarvestResourcePayload {
  nodeId?: string;
  phase?: 'start' | 'stop';
}

export interface JoinLobbyOptions {
  playerName: string;
}

export interface PlayerInputPayload {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  /** Optional camera-relative analog movement (-1..1) for touch joysticks. */
  moveX?: number;
  moveZ?: number;
  /** Optional world-space destination for 3/4 ARPG click-to-move. */
  moveTargetX?: number;
  moveTargetZ?: number;
  aimRotationY?: number;
  cameraYaw?: number;
}

export interface SetReadyPayload {
  isReady?: boolean;
  assetsLoaded?: boolean;
}

export interface EquipLoadoutPayload {
  weapon?: WeaponType;
  equipment?: Partial<EquipmentLoadout>;
}

export interface EquipFromInventoryPayload {
  itemId: string;
}

export interface UnequipSlotPayload {
  slot: GearSlotId;
}

export interface DropItemPayload {
  source: 'inventory' | 'equipped';
  itemId?: string;
  slot?: GearSlotId;
}

export interface PickupItemPayload {
  itemId?: string;
}

export interface LootPlayerPayload {
  targetSessionId: string;
  source: 'equipped' | 'inventory';
  slot?: GearSlotId;
  itemId?: string;
  autoEquip?: boolean;
}

export interface AttackPayload {
  phase?: 'start' | 'release';
  aimRotationY?: number;
}

export type ArenaItemKind = 'weapon' | 'armor';
export type PickupVisualType = 'model' | 'orb';

export interface InventoryItem {
  id: string;
  kind: ArenaItemKind;
  label: string;
  weapon?: WeaponType;
  slot?: EquipmentSlot;
  visualType: PickupVisualType;
}

export interface ArenaItemSnapshot {
  id: string;
  kind: ArenaItemKind;
  label: string;
  weapon?: WeaponType;
  slot?: EquipmentSlot;
  visualType: PickupVisualType;
  x: number;
  z: number;
}

export type ProjectileKind = 'arrow';

export interface ProjectileSnapshot {
  id: string;
  ownerSessionId: string;
  kind: ProjectileKind;
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface ChatMessagePayload {
  id: string;
  senderSessionId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface PlayerSnapshot {
  sessionId: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  health: number;
  maxHealth: number;
  isAlive: boolean;
  weapon: WeaponType;
  action: PlayerAction;
  attackSeq: number;
  chargeRatio?: number;
  isHost: boolean;
  isReady: boolean;
  assetsLoaded: boolean;
  kills: number;
  equipment: EquipmentLoadout;
  inventory: InventoryItem[];
  resources: PlayerResources;
}

export interface HealthResponse {
  status: 'ok';
  server: 'barrowfolk-api';
  database: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface MatchRecord {
  id: string;
  roomId: string;
  lobbyName: string;
  gameType?: GameType;
  winnerSessionId: string;
  winnerName: string;
  playerCount: number;
  startedAt: string;
  endedAt: string;
}

export type BuildableCategory = 'structure' | 'prop';

export type BuildableSnapMode = 'chain' | 'grid' | 'free';

export interface SnapConnector {
  localOffset: readonly [number, number, number];
}

export interface BuildableFootprint {
  width: number;
  depth: number;
  height: number;
}

export interface BuildableCollisionConfig {
  blocksMovement: boolean;
  blocksProjectiles: boolean;
  collider?: Partial<BuildableFootprint>;
}

export interface BuildableSnappingConfig {
  defaultMode: BuildableSnapMode;
  connectors?: readonly SnapConnector[];
  chainAnglesDeg?: readonly number[];
}

export interface BuildableDefinition {
  id: string;
  label: string;
  category: BuildableCategory;
  description: string;
  modelUrl?: string;
  footprint: BuildableFootprint;
  collision: BuildableCollisionConfig;
  snapping: BuildableSnappingConfig;
  cost?: Partial<PlayerResources>;
  maxHealth: number;
}

export interface PlacedStructureSnapshot {
  id: string;
  buildableId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  ownerSessionId: string;
  createdAt: number;
  health: number;
  maxHealth: number;
}

export interface PlaceStructurePayload {
  buildableId: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface UpdateStructurePayload {
  id: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface RemoveStructurePayload {
  id: string;
}

export interface SpawnPlaygroundNpcPayload {
  npcType: NpcType;
  x: number;
  z: number;
  rotationY?: number;
}

export interface SpawnPlaygroundItemPayload {
  kind: ArenaItemKind;
  weapon?: WeaponType;
  slot?: EquipmentSlot;
  x: number;
  z: number;
}

export type PlaygroundQuickAction =
  | 'replenish_resources'
  | 'heal_player'
  | 'clear_npcs'
  | 'clear_items';

export interface PlaygroundActionPayload {
  action: PlaygroundQuickAction;
}
