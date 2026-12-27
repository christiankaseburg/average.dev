export type PlayerAction = 'idle' | 'move';

export interface PlayerInputPayload {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  cameraYaw: number;
  // [CAMERA_VIEW: third-person]
  aimRotationY?: number;
  seq?: number;
}

export interface PlayerBoxSnapshot {
  sessionId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  vx: number;
  vz: number;
  action: PlayerAction;
  lastInputSeq: number;
  joinOrder: number;
  connected: boolean;
}

export interface CreateGameOptions {
  gameName?: string;
  playerName?: string;
}

export interface JoinGameOptions {
  playerName?: string;
}

export interface GameMetadata {
  gameName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface GameSummary {
  roomId: string;
  gameName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface HealthResponse {
  status: 'ok';
  server: string;
  uptimeSeconds: number;
  timestamp: string;
}

export type StudioToolId = 'playground';

export interface StudioToolDefinition {
  id: StudioToolId;
  name: string;
  description: string;
  badge: string;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type StructureCategory = 'defense' | 'support' | 'structure' | 'test';

export type PlacementMode = 'single' | 'line';

export type StructurePrimitiveKind =
  | 'wall_box'
  | 'pillar_column'
  | 'gate_arch'
  | 'tower_block';

export interface StructureGridFootprint {
  widthCells: number;
  depthCells: number;
}

export interface StructureDimensions {
  width: number;
  height: number;
  depth: number;
}

export interface StructurePrimitiveSpec {
  kind: StructurePrimitiveKind;
  primaryColor: string;
  accentColor: string;
}

export interface StructureDefinition {
  id: string;
  name: string;
  category: StructureCategory;
  description: string;
  gridFootprint: StructureGridFootprint;
  dimensions: StructureDimensions;
  placementMode: PlacementMode;
  primitive: StructurePrimitiveSpec;
  modelUrl?: string;
}

export interface StructureSnapshot {
  id: string;
  structureId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  ownerSessionId: string;
  createdAt: number;
}

export interface StructurePlacementInput {
  structureId: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface PlaceStructuresPayload {
  placements: StructurePlacementInput[];
}

export interface RemoveStructurePayload {
  structureId: string;
}

export type ChatEntryKind = 'player' | 'system' | 'warning';

export interface ChatSendPayload {
  text: string;
}

export interface ChatMessageEventPayload {
  id: string;
  kind: ChatEntryKind;
  senderName?: string;
  senderColor?: string;
  senderSessionId?: string;
  text: string;
  timestamp: number;
}
