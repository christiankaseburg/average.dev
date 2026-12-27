import { MAX_CHAT_MESSAGE_LENGTH } from './constants';
import type {
  ChatMessageEventPayload,
  ChatSendPayload,
  PlaceStructuresPayload,
  PlayerInputPayload,
  RemoveStructurePayload,
} from './types';

/**
 * Client-to-server directional commands validated and executed authoritatively by PalisadeRoom.
 */
export const CLIENT_COMMANDS = {
  PLAYER_INPUT: 'cmd:player:input',
  BUILD_PLACE: 'cmd:build:place',
  BUILD_REMOVE: 'cmd:build:remove',
  CHAT_SEND: 'cmd:chat:send',
} as const;

/**
 * Server-to-client transient directional events (not persisted in Colyseus Schema state).
 */
export const SERVER_EVENTS = {
  BUILD_REJECTED: 'evt:build:rejected',
  CHAT_MESSAGE: 'evt:chat:message',
} as const;

export type ClientCommandName = (typeof CLIENT_COMMANDS)[keyof typeof CLIENT_COMMANDS];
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

export interface ClientCommandPayloads {
  [CLIENT_COMMANDS.PLAYER_INPUT]: PlayerInputPayload;
  [CLIENT_COMMANDS.BUILD_PLACE]: PlaceStructuresPayload;
  [CLIENT_COMMANDS.BUILD_REMOVE]: RemoveStructurePayload;
  [CLIENT_COMMANDS.CHAT_SEND]: ChatSendPayload;
}

export interface ServerEventPayloads {
  [SERVER_EVENTS.BUILD_REJECTED]: BuildRejectedEventPayload;
  [SERVER_EVENTS.CHAT_MESSAGE]: ChatMessageEventPayload;
}

/**
 * Validates and normalizes an untrusted client `cmd:chat:send` payload.
 */
export function sanitizeChatSendPayload(raw: unknown): ChatSendPayload | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as { text?: unknown };
  if (typeof record.text !== 'string') {
    return null;
  }
  const cleaned = record.text.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return null;
  }
  return { text: cleaned.slice(0, MAX_CHAT_MESSAGE_LENGTH) };
}
