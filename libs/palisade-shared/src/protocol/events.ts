import type { ChatMessageEventPayload } from '../chat';
import type { CombatHitEventPayload } from '../combat';
import type { WeaponStyle } from '../player';

/**
 * Server-to-client transient directional events (not persisted in Colyseus Schema state).
 */
export const SERVER_EVENTS = {
  BUILD_REJECTED: 'evt:build:rejected',
  CHAT_MESSAGE: 'evt:chat:message',
  PLAYER_ATTACK: 'evt:player:attack',
  COMBAT_HIT: 'evt:combat:hit',
  COMBAT_ELIMINATED: 'evt:combat:eliminated',
  COMBAT_RESPAWN: 'evt:combat:respawn',
  LOBBY_KICKED: 'evt:lobby:kicked',
  PLAYER_PING: 'evt:player:ping',
} as const;

export type ServerEventName = (typeof SERVER_EVENTS)[keyof typeof SERVER_EVENTS];

export type BuildRejectionReason =
  | 'invalid_payload'
  | 'unknown_structure'
  | 'disallowed_structure'
  | 'out_of_bounds'
  | 'overlap'
  | 'blocked_by_map'
  | 'structure_limit'
  | 'not_found'
  | 'not_owner';

export interface BuildRejectedEventPayload {
  reason: BuildRejectionReason;
  message: string;
  structureId?: string;
}

export interface PlayerAttackEventPayload {
  sessionId: string;
  comboStep: 1 | 2;
  buffered?: boolean;
  weaponStyle: WeaponStyle;
  aimYaw?: number;
  timestamp: number;
}

export interface CombatEliminatedEventPayload {
  targetId: string;
  attackerId: string;
  targetName: string;
  attackerName: string;
}

export interface CombatRespawnEventPayload {
  sessionId: string;
  x: number;
  y: number;
  z: number;
}

export interface LobbyKickedEventPayload {
  reason: string;
  kickedByName: string;
}

export interface PlayerPingEventPayload {
  seq: number;
}

export interface ServerEventPayloads {
  [SERVER_EVENTS.BUILD_REJECTED]: BuildRejectedEventPayload;
  [SERVER_EVENTS.CHAT_MESSAGE]: ChatMessageEventPayload;
  [SERVER_EVENTS.PLAYER_ATTACK]: PlayerAttackEventPayload;
  [SERVER_EVENTS.COMBAT_HIT]: CombatHitEventPayload;
  [SERVER_EVENTS.COMBAT_ELIMINATED]: CombatEliminatedEventPayload;
  [SERVER_EVENTS.COMBAT_RESPAWN]: CombatRespawnEventPayload;
  [SERVER_EVENTS.LOBBY_KICKED]: LobbyKickedEventPayload;
  [SERVER_EVENTS.PLAYER_PING]: PlayerPingEventPayload;
}
