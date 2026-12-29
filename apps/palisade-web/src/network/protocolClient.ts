import type { Room } from '@colyseus/sdk';
import {
  onTypedServerEvent,
  sendTypedCommand,
  type ClientCommandName,
  type ClientCommandPayloads,
  type ServerEventName,
  type ServerEventPayloads,
} from '@average.dev/palisade-shared';

/**
 * Typed client-to-server Colyseus command sender.
 * Catches missing/mismatched payload fields at compile time.
 */
export function sendCommand<K extends ClientCommandName>(
  room: Room,
  command: K,
  payload: ClientCommandPayloads[K]
): void {
  sendTypedCommand(room, command, payload);
}

/**
 * Typed server-to-client Colyseus event listener.
 */
export function onServerEvent<K extends ServerEventName>(
  room: Room,
  event: K,
  handler: (payload: ServerEventPayloads[K]) => void
): void {
  onTypedServerEvent(room, event, handler);
}
