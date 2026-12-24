import type { CharacterId } from './characters';
import type { MinigameId } from './minigames';

export const MESSAGE_TYPES = {
  // client → server
  SELECT_CHARACTER: 'select_character',
  SET_READY: 'set_ready',
  SET_MODE: 'set_mode',
  SET_GAME_SETTING: 'set_game_setting',
  START_PARTY: 'start_party',
  TRY_AGAIN: 'try_again',
  SET_AUTO_RETRY: 'set_auto_retry',
  KICK_PLAYER: 'kick_player',
  TRANSFER_LEADER: 'transfer_leader',
  DISBAND_PARTY: 'disband_party',
  END_GAME: 'end_game',
  ASSETS_LOADED: 'assets_loaded',
  INPUT: 'input',
  PAUSE_GAME: 'pause_game',
  RESUME_GAME: 'resume_game',
  RETURN_TO_LOBBY: 'return_to_lobby',
  PING: 'ping',
  // server → client
  PONG: 'pong',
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
  | { kind: 'tournament'; minigameIds?: MinigameId[] }
  | { kind: 'single'; minigameId: MinigameId };

export interface SetGameSettingPayload {
  minigameId: MinigameId;
  key: string;
  value: string;
}

export interface SetAutoRetryPayload {
  enabled: boolean;
  delaySeconds?: number;
}

export interface KickPlayerPayload {
  sessionId: string;
}

export interface TransferLeaderPayload {
  sessionId: string;
}

export interface ErrorPayload {
  message: string;
}

export interface KickedPayload {
  reason: string;
}

export interface PingPayload {
  sentAt: number;
  rttMs?: number;
}

export interface PongPayload {
  sentAt: number;
}
