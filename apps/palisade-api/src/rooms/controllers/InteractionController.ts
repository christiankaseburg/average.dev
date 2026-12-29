import type { Client } from 'colyseus';
import {
  SERVER_EVENTS,
  canInteractWithStructure,
  getCoreStructureDefinition,
  getNextInteractionState,
  type ObjectInteractPayload,
} from '@average.dev/palisade-shared';
import type { BuildingController } from './BuildingController';
import type { RoomRuntimeContext } from './types';

/**
 * Validates proximity, cooldowns, and state transitions for interactive structures (e.g. gates).
 */
export class InteractionController {
  private readonly lastInteractionAtMs = new Map<string, number>();

  constructor(
    private readonly ctx: RoomRuntimeContext,
    private readonly building: BuildingController
  ) {}

  reset(): void {
    this.lastInteractionAtMs.clear();
  }

  handleObjectInteract(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    const player = state.players.get(client.sessionId);
    if (!player || !player.alive || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<ObjectInteractPayload>;
    if (typeof record.objectId !== 'string' || record.objectId.trim().length === 0) {
      return;
    }
    const structure = state.structures.get(record.objectId.trim());
    if (!structure) {
      return;
    }
    const snapshot = this.building.toStructureSnapshot(structure);
    const check = canInteractWithStructure(player, snapshot, getCoreStructureDefinition);
    if (!check.allowed) {
      return;
    }
    const now = Date.now();
    const key = `${client.sessionId}:${structure.id}`;
    const last = this.lastInteractionAtMs.get(key) ?? 0;
    if (now - last < check.interaction.cooldownMs) {
      return;
    }
    const nextState = getNextInteractionState(check.interaction.id, check.currentState);
    if (!nextState) {
      return;
    }
    this.lastInteractionAtMs.set(key, now);
    structure.interactionState = nextState;
    this.building.markDirty(true);
    this.ctx.broadcastEvent(SERVER_EVENTS.OBJECT_INTERACTED, {
      objectId: structure.id,
      kind: check.interaction.kind,
      interactionState: nextState,
      actorSessionId: client.sessionId,
    });
    this.ctx.getModeHandler().onStructureInteracted?.(this.ctx.getModeContext(), structure);
  }
}
