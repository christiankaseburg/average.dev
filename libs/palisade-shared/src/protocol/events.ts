import type { ChatMessageEventPayload } from '../chat';
import type { WeaponStyle } from '../player';

/**
 * Server-to-client transient directional events (not persisted in Colyseus Schema state).
 */
export const SERVER_EVENTS = {
  BUILD_REJECTED: 'evt:build:rejected',
  CHAT_MESSAGE: 'evt:chat:message',
  PLAYER_ATTACK: 'evt:player:attack',
} as const;

export type ServerEventName = (typeof SERVER_EVENTS)[keyof typeof SERVER_EVENTS];

export type BuildRejectionReason =
  | 'invalid_payload'
  | 'unknown_structure'
  | 'disallowed_structure'
  | 'out_of_bounds'
  | 'overlap'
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
  weaponStyle: WeaponStyle;
  timestamp: number;
}

export interface ServerEventPayloads {
  [SERVER_EVENTS.BUILD_REJECTED]: BuildRejectedEventPayload;
  [SERVER_EVENTS.CHAT_MESSAGE]: ChatMessageEventPayload;
  [SERVER_EVENTS.PLAYER_ATTACK]: PlayerAttackEventPayload;
}
