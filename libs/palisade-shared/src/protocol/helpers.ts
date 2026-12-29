import type { ClientCommandName, ClientCommandPayloads } from './commands';
import type { ServerEventName, ServerEventPayloads } from './events';

export interface CommandSenderLike {
  send(type: string, message?: unknown): void;
}

export interface EventSourceLike {
  onMessage(type: string, callback: (payload: unknown) => void): unknown;
}

/**
 * Compile-time-checked directional client→server command dispatch helper.
 */
export function sendTypedCommand<K extends ClientCommandName>(
  sender: CommandSenderLike,
  command: K,
  payload: ClientCommandPayloads[K]
): void {
  sender.send(command, payload);
}

/**
 * Compile-time-checked directional server→client event subscription helper.
 */
export function onTypedServerEvent<K extends ServerEventName>(
  source: EventSourceLike,
  event: K,
  handler: (payload: ServerEventPayloads[K]) => void
): void {
  source.onMessage(event, (raw) => {
    handler(raw as ServerEventPayloads[K]);
  });
}
