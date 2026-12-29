import type { Client, Room } from 'colyseus';
import type {
  ClientCommandName,
  MapDefinition,
  ServerEventName,
  ServerEventPayloads,
  Vec3,
  WorldCollisionIndex,
} from '@average.dev/palisade-shared';
import type { GameModeContext, GameModeHandler } from '../../modes';
import { recordCommandHandled } from '../../observability';
import type { GameState } from '../schema/GameState';

/**
 * Compile-time-checked command handler registration helper for Colyseus rooms.
 */
export function registerCommand<K extends ClientCommandName>(
  room: Room,
  command: K,
  handler: (client: Client, payload: unknown) => void
): void {
  room.onMessage(command, (client: Client, payload: unknown) => {
    recordCommandHandled(command);
    handler(client, payload);
  });
}

/**
 * Shared runtime surface exposed by `GameRoom` to its domain controllers.
 * `state` is implemented as a getter so controllers never retain a stale reference.
 */
export interface RoomRuntimeContext {
  readonly state: GameState;
  getClients(): readonly Client[];
  getActiveMap(): MapDefinition;
  setActiveMap(map: MapDefinition): void;
  setMaxClients(count: number): void;
  getModeHandler(): GameModeHandler;
  setModeHandler(handler: GameModeHandler): void;
  getModeContext(): GameModeContext;
  getCollisionIndex(): WorldCollisionIndex;
  getSimTimeMs(): number;
  sendEvent<K extends ServerEventName>(
    client: Client,
    event: K,
    payload: ServerEventPayloads[K]
  ): void;
  broadcastEvent<K extends ServerEventName>(
    event: K,
    payload: ServerEventPayloads[K]
  ): void;
  broadcastSystemMessage(text: string): void;
  refreshMetadata(): Promise<void> | void;
  disconnectRoom(): Promise<unknown>;
  rebuildMapCollision(): void;
  syncMapResources(): void;
  computePlayerSpawn(joinOrder: number): Vec3;
  getPlayerSpawnMinRadius(): number;
}
