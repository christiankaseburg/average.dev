export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CreateGameOptions {
  gameName?: string;
  playerName?: string;
}

export interface JoinGameOptions {
  playerName?: string;
}

export type RoomPhase = 'lobby' | 'playing';

export interface GameMetadata {
  gameName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  createdAt: number;
}

export interface GameSummary {
  roomId: string;
  gameName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  createdAt: number;
}

export interface HealthResponse {
  status: 'ok';
  server: string;
  uptimeSeconds: number;
  timestamp: string;
}

export type StudioToolId = 'playground' | 'character-viewer' | 'structure-viewer';

export interface StudioToolDefinition {
  id: StudioToolId;
  name: string;
  description: string;
  badge: string;
}
