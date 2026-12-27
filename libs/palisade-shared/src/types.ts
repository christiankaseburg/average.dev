export type PlayerAction = 'idle' | 'move';

export interface PlayerInputPayload {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  cameraYaw: number;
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
