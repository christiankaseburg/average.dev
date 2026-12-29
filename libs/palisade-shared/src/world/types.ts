export type GameModeId = 'survivor' | 'sandbox';

export function isGameModeId(value: unknown): value is GameModeId {
  return value === 'survivor' || value === 'sandbox';
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CreateGameOptions {
  gameName?: string;
  playerName?: string;
  mapId?: string;
  gameMode?: GameModeId;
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
  mapId: string;
  gameMode: GameModeId;
  createdAt: number;
}

export interface GameSummary {
  roomId: string;
  gameName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  mapId: string;
  gameMode: GameModeId;
  createdAt: number;
}

export interface HealthResponse {
  status: 'ok';
  server: string;
  uptimeSeconds: number;
  timestamp: string;
}
