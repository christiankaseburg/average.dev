import type { CharacterId } from './characters';
import type { MinigameId } from './minigames';

export const MESSAGE_TYPES = {
  // client → server
  SELECT_CHARACTER: 'select_character',
  SET_READY: 'set_ready',
  SET_MODE: 'set_mode',
  START_PARTY: 'start_party',
  KICK_PLAYER: 'kick_player',
  DISBAND_PARTY: 'disband_party',
  END_GAME: 'end_game',
  ASSETS_LOADED: 'assets_loaded',
  INPUT: 'input',
  PAUSE_GAME: 'pause_game',
  RESUME_GAME: 'resume_game',
  RETURN_TO_LOBBY: 'return_to_lobby',
  // server → client
  GAME_EVENT: 'game_event',
  ERROR: 'error',
  KICKED: 'kicked',
  PARTY_DISBANDED: 'party_disbanded',
} as const;

export interface PlayerInputPayload {
  /** Monotonic client sequence number, echoed back as `lastInputSeq`. */
  seq: number;
  /** World-space movement (already rotated by camera yaw), magnitude ≤ 1. */
  moveX: number;
  moveZ: number;
  jump: boolean;
  push: boolean;
}

export interface SelectCharacterPayload {
  characterId: CharacterId;
}

export interface SetReadyPayload {
  ready: boolean;
}

export type SetModePayload =
  | { kind: 'tournament' }
  | { kind: 'single'; minigameId: MinigameId };

export interface KickPlayerPayload {
  sessionId: string;
}

export interface ErrorPayload {
  message: string;
}

export interface KickedPayload {
  reason: string;
}
