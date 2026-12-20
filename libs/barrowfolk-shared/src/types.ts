export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'ended';

export type WeaponType = 'unarmed' | 'sword' | 'bow';

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'punch'
  | 'sword'
  | 'bow_draw'
  | 'bow_release'
  | 'death';

export type EquipmentSlot =
  | 'hood'
  | 'shirt'
  | 'pants'
  | 'shoes'
  | 'belt'
  | 'shoulderArmor'
  | 'armArmor'
  | 'armGuard'
  | 'kneeGuard'
  | 'shinCloth';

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
    hood: DEFAULT_COLOR_HEX,
    shirt: DEFAULT_COLOR_HEX,
    pants: DEFAULT_COLOR_HEX,
    shoes: DEFAULT_COLOR_HEX,
    belt: DEFAULT_COLOR_HEX,
    shoulderArmor: DEFAULT_COLOR_HEX,
    armArmor: DEFAULT_COLOR_HEX,
    armGuard: DEFAULT_COLOR_HEX,
    kneeGuard: DEFAULT_COLOR_HEX,
    shinCloth: DEFAULT_COLOR_HEX,
  },
};

export function createDefaultCharacterColors(): CharacterColorScheme {
  return {
    skin: DEFAULT_CHARACTER_COLORS.skin,
    slots: { ...DEFAULT_CHARACTER_COLORS.slots },
  };
}

export const DEFAULT_EQUIPMENT_LOADOUT: Readonly<EquipmentLoadout> = {
  hood: false,
  shirt: true,
  pants: true,
  shoes: true,
  belt: true,
  shoulderArmor: false,
  armArmor: false,
  armGuard: false,
  kneeGuard: false,
  shinCloth: false,
};

export interface LobbyMetadata {
  lobbyName: string;
  phase: MatchPhase;
  hostName: string;
  maxPlayers: number;
  createdAt: number;
}

export interface LobbySummary {
  roomId: string;
  lobbyName: string;
  phase: MatchPhase;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface CreateLobbyOptions {
  lobbyName: string;
  playerName: string;
  maxPlayers?: number;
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
