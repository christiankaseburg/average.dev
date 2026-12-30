import type { PlayerBuildPayload } from '../builds/types';

export type GameModeId = 'survivor' | 'sandbox' | 'duel' | 'tower_defense';

export function isGameModeId(value: unknown): value is GameModeId {
  return (
    value === 'survivor' ||
    value === 'sandbox' ||
    value === 'duel' ||
    value === 'tower_defense'
  );
}

export type DuelPhase =
  | 'idle'
  | 'waiting_for_challenger'
  | 'countdown'
  | 'fighting'
  | 'bout_end';

export type DuelWinReason = '' | 'ko' | 'ring_out' | 'timeout' | 'forfeit';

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
  build?: PlayerBuildPayload;
}

export interface JoinGameOptions {
  playerName?: string;
  build?: PlayerBuildPayload;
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
