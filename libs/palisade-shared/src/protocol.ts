import type {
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
} as const;

/**
 * Server-to-client transient directional events (not persisted in Colyseus Schema state).
 */
export const SERVER_EVENTS = {
  BUILD_REJECTED: 'evt:build:rejected',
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
}

export interface ServerEventPayloads {
  [SERVER_EVENTS.BUILD_REJECTED]: BuildRejectedEventPayload;
}
