import type { CharacterId } from './characters';
import type { MinigameId } from './minigames';

export type PartyPhase =
  | 'lobby'
  | 'loading'
  | 'countdown'
  | 'playing'
  | 'round_results'
  | 'tournament_results';

/** What the server says a player is doing. The client maps this to animation clips. */
export type PlayerAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'push'
  | 'knocked'
  | 'getup'
  | 'celebrate'
  | 'sad'
  | 'eliminated';

/** Discrete things that happened. The client maps these to effects and sounds. */
export type GameEvent =
  | { type: 'push_hit'; attackerId: string; targetId: string }
  | { type: 'push_miss'; attackerId: string }
  | { type: 'knockdown'; sessionId: string; source: string }
  | { type: 'eliminated'; sessionId: string; placement: number }
  | { type: 'respawn'; sessionId: string }
  | { type: 'tile_shake'; entityId: string }
  | { type: 'tile_fall'; entityId: string }
  | { type: 'checkpoint'; sessionId: string; index: number }
  | { type: 'finish'; sessionId: string; placement: number }
  | { type: 'countdown'; value: number }
  | { type: 'go' }
  | { type: 'round_end'; minigameId: MinigameId };

export interface LobbyMetadata {
  lobbyName: string;
  leaderName: string;
  phase: PartyPhase;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface LobbySummary extends LobbyMetadata {
  roomId: string;
}

export interface HealthResponse {
  status: 'ok';
  server: 'christmas-party-api';
  uptimeSeconds: number;
  timestamp: string;
}

export interface CreatePartyOptions {
  playerName: string;
  lobbyName?: string;
}

export interface JoinPartyOptions {
  playerName: string;
}

export interface PlacementEntry {
  sessionId: string;
  placement: number;
  points: number;
}

export interface PauseSnapshot {
  paused: boolean;
  pausedBySessionId: string;
  pausedByName: string;
}

export interface PlayerSummary {
  sessionId: string;
  name: string;
  characterId: CharacterId | '';
}
