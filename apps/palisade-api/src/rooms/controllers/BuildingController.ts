import type { Client } from 'colyseus';
import {
  MAP_GAME_LIMITS,
  SERVER_EVENTS,
  applyValidatedPlacements,
  getCoreStructureDefinition,
  sanitizePlaceStructuresPayload,
  sanitizeRemoveStructurePayload,
  sanitizeRemoveStructuresBatchPayload,
  sanitizeUpgradeStructuresPayload,
  type BuildRejectionReason,
  type RejectedPlacement,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import type { SpawnStructureParams } from '../../modes';
import { StructureSchema } from '../schema/GameState';
import type { RoomRuntimeContext } from './types';

function describePlacementRejection(rejected: RejectedPlacement): {
  reason: BuildRejectionReason;
  message: string;
} {
  if (rejected.reason === 'unknown_structure') {
    const coreDef = getCoreStructureDefinition(rejected.structureId);
    if (coreDef?.buildableByPlayer === false) {
      return {
        reason: 'disallowed_structure',
        message: `Structure "${rejected.structureId}" cannot be placed by players.`,
      };
    }
    return {
      reason: 'unknown_structure',
      message: `Unknown structure "${rejected.structureId}".`,
    };
  }
  if (rejected.reason === 'out_of_bounds') {
    return {
      reason: 'out_of_bounds',
      message: 'Structure placement is outside map bounds.',
    };
  }
  if (rejected.reason === 'blocked_by_map') {
    return {
      reason: 'blocked_by_map',
      message: 'Cannot build over trees, rocks, or restricted map zones.',
    };
  }
  return {
    reason: 'overlap',
    message: 'Structure placement overlaps an existing structure.',
  };
}

/**
 * Manages authoritative structure placement, removal, damage, destruction,
 * and cached structure snapshot arrays.
 */
export class BuildingController {
  private nextStructureSeq = 0;
  private cachedStructureSnapshots: StructureSnapshot[] = [];
  private structureSnapshotsDirty = true;

  constructor(private readonly ctx: RoomRuntimeContext) {}

  reset(): void {
    this.nextStructureSeq = 0;
    this.cachedStructureSnapshots = [];
    this.structureSnapshotsDirty = true;
  }

  markDirty(collisionChanged = true): void {
    this.structureSnapshotsDirty = true;
    if (collisionChanged) {
      this.ctx.getCollisionIndex().markStructuresDirty();
    }
  }

  toStructureSnapshot(s: StructureSchema): StructureSnapshot {
    return {
      id: s.id,
      structureId: s.structureId,
      x: s.x,
      y: 0,
      z: s.z,
      rotationY: s.rotationY,
      ownerSessionId: s.ownerSessionId,
      createdAt: s.createdAt,
      hp: s.hp,
      maxHp: s.maxHp,
      interactionState: s.interactionState,
      sectorIndex: s.sectorIndex >= 0 ? s.sectorIndex : undefined,
      accentColor: s.accentColor || undefined,
    };
  }

  collectStructureSnapshots(): StructureSnapshot[] {
    if (!this.structureSnapshotsDirty) {
      return this.cachedStructureSnapshots;
    }
    const out: StructureSnapshot[] = [];
    this.ctx.state.structures.forEach((s) => {
      out.push(this.toStructureSnapshot(s));
    });
    this.cachedStructureSnapshots = out;
    this.structureSnapshotsDirty = false;
    return out;
  }

  spawnStructure(params: SpawnStructureParams): StructureSchema | null {
    const def = getCoreStructureDefinition(params.structureId);
    if (!def) {
      return null;
    }
    this.nextStructureSeq += 1;
    const schema = new StructureSchema();
    schema.id = `struct_${this.nextStructureSeq}`;
    schema.structureId = params.structureId;
    schema.x = params.x;
    schema.z = params.z;
    schema.rotationY = params.rotationY ?? 0;
    schema.ownerSessionId = params.ownerSessionId ?? 'system';
    schema.createdAt = Date.now();
    schema.hp = def.maxHp;
    schema.maxHp = def.maxHp;
    schema.interactionState = def.interaction?.defaultState ?? '';
    schema.sectorIndex = params.sectorIndex ?? -1;
    schema.accentColor = params.accentColor ?? '';
    this.ctx.state.structures.set(schema.id, schema);
    this.markDirty(true);
    return schema;
  }

  damageStructure(structureId: string, damage: number, attackerId: string): boolean {
    const struct = this.ctx.state.structures.get(structureId);
    if (!struct) {
      return false;
    }
    const dmg = Math.max(1, Math.round(damage));
    const nextHp = Math.max(0, struct.hp - dmg);
    struct.hp = nextHp;
    this.markDirty(false);
    const def = getCoreStructureDefinition(struct.structureId);
    this.ctx.broadcastEvent(SERVER_EVENTS.STRUCTURE_HIT, {
      structureId: struct.id,
      attackerId,
      damage: dmg,
      remainingHp: nextHp,
      maxHp: struct.maxHp,
      x: struct.x,
      y: 1.0,
      z: struct.z,
    });
    if (nextHp <= 0) {
      this.ctx.state.structures.delete(structureId);
      this.markDirty(true);
      this.ctx.broadcastEvent(SERVER_EVENTS.STRUCTURE_DESTROYED, {
        structureId: struct.id,
        structureTypeId: struct.structureId,
        x: struct.x,
        y: 0,
        z: struct.z,
        isCenterBase: Boolean(def?.isCenterBase),
      });
      this.ctx.getModeHandler().onStructureRemoved?.(this.ctx.getModeContext(), struct);
      return true;
    }
    return false;
  }

  handlePlaceStructures(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    if (!state.players.has(client.sessionId)) {
      return;
    }
    if (!this.ctx.getModeHandler().capabilities.allowBuilding) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'disallowed_structure',
        message: 'Building is disabled in this game mode.',
      });
      return;
    }

    const { placements } = sanitizePlaceStructuresPayload(payload);
    if (placements.length === 0) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'invalid_payload',
        message: 'No valid placements provided.',
      });
      return;
    }

    const existing = this.collectStructureSnapshots();
    const { accepted, rejected } = applyValidatedPlacements(
      placements,
      existing,
      (id) => {
        const def = getCoreStructureDefinition(id);
        return def && def.buildableByPlayer !== false ? def : undefined;
      },
      this.ctx.getActiveMap().playableSize,
      this.ctx.getCollisionIndex().getMapCollision().buildBlockerRanges,
      getCoreStructureDefinition
    );

    if (accepted.length === 0 && rejected.length > 0) {
      const firstRejection = rejected[0];
      const { reason, message } = describePlacementRejection(firstRejection);
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason,
        message,
        structureId: firstRejection.structureId,
      });
      return;
    }

    const remainingCapacity = Math.max(
      0,
      MAP_GAME_LIMITS.maxStructuresPerRoom - state.structures.size
    );
    if (remainingCapacity === 0 && accepted.length > 0) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'structure_limit',
        message: `Room structure limit (${MAP_GAME_LIMITS.maxStructuresPerRoom}) reached.`,
      });
      return;
    }
    const cappedAccepted = accepted.slice(0, remainingCapacity);
    const modeCtx = this.ctx.getModeContext();
    const modeHandler = this.ctx.getModeHandler();

    const modeValidated = modeHandler.validateStructurePlacements
      ? modeHandler.validateStructurePlacements(
          modeCtx,
          client.sessionId,
          cappedAccepted
        )
      : { accepted: cappedAccepted };

    if (modeValidated.accepted.length === 0) {
      if (modeValidated.rejectedReason) {
        this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
          reason: modeValidated.rejectedReason,
          message:
            modeValidated.rejectedMessage ?? 'Structure placement rejected.',
        });
      }
      return;
    }

    const playerSector = modeHandler.getPlayerSectorIndex?.(
      modeCtx,
      client.sessionId
    ) ?? -1;
    const now = Date.now();
    const placedSchemas: StructureSchema[] = [];
    for (const item of modeValidated.accepted) {
      const def = getCoreStructureDefinition(item.structureId);
      this.nextStructureSeq += 1;
      const schema = new StructureSchema();
      schema.id = `struct_${this.nextStructureSeq}`;
      schema.structureId = item.structureId;
      schema.x = item.x;
      schema.z = item.z;
      schema.rotationY = item.rotationY;
      schema.ownerSessionId = client.sessionId;
      schema.createdAt = now;
      schema.hp = def?.maxHp ?? 180;
      schema.maxHp = def?.maxHp ?? 180;
      schema.interactionState = def?.interaction?.defaultState ?? '';
      schema.sectorIndex = playerSector;
      schema.accentColor = '';
      state.structures.set(schema.id, schema);
      placedSchemas.push(schema);
      modeHandler.onStructurePlaced?.(modeCtx, schema);
    }
    if (placedSchemas.length > 0) {
      modeHandler.onStructuresPurchased?.(modeCtx, client.sessionId, placedSchemas);
      this.markDirty(true);
    }
  }

  handleRemoveStructuresBatch(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    if (!state.players.has(client.sessionId)) {
      return;
    }
    if (!this.ctx.getModeHandler().capabilities.allowStructureRemoval) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'disallowed_structure',
        message: 'Removing structures is disabled in this game mode.',
      });
      return;
    }
    const sanitized = sanitizeRemoveStructuresBatchPayload(payload);
    if (!sanitized || sanitized.structureIds.length === 0) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'invalid_payload',
        message: 'Invalid batch removal request.',
      });
      return;
    }

    const removed: StructureSchema[] = [];
    for (const id of sanitized.structureIds) {
      const structure = state.structures.get(id);
      if (!structure) {
        continue;
      }
      if (getCoreStructureDefinition(structure.structureId)?.isCenterBase) {
        continue;
      }
      if (structure.ownerSessionId !== client.sessionId) {
        continue;
      }
      state.structures.delete(id);
      removed.push(structure);
    }

    if (removed.length === 0) {
      return;
    }
    this.markDirty(true);
    const modeCtx = this.ctx.getModeContext();
    const modeHandler = this.ctx.getModeHandler();
    if (modeHandler.onStructuresBatchRemoved) {
      modeHandler.onStructuresBatchRemoved(modeCtx, client.sessionId, removed);
    } else {
      for (const s of removed) {
        modeHandler.onStructureRemoved?.(modeCtx, s);
      }
    }
  }

  handleUpgradeStructures(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    if (!state.players.has(client.sessionId)) {
      return;
    }
    const sanitized = sanitizeUpgradeStructuresPayload(payload);
    if (!sanitized || sanitized.structureIds.length === 0) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'invalid_payload',
        message: 'Invalid upgrade request.',
      });
      return;
    }
    const modeHandler = this.ctx.getModeHandler();
    if (!modeHandler.handleUpgradeStructures) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'not_upgradeable',
        message: 'Upgrades are not enabled in this game mode.',
      });
      return;
    }
    const result = modeHandler.handleUpgradeStructures(
      this.ctx.getModeContext(),
      client.sessionId,
      sanitized.structureIds
    );
    if (result.upgradedIds.length > 0) {
      this.markDirty(true);
    } else if (result.rejectedReason) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: result.rejectedReason,
        message: result.rejectedMessage ?? 'Structure upgrade rejected.',
      });
    }
  }

  handleRemoveStructure(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    if (!state.players.has(client.sessionId)) {
      return;
    }
    if (!this.ctx.getModeHandler().capabilities.allowStructureRemoval) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'disallowed_structure',
        message: 'Removing structures is disabled in this game mode.',
      });
      return;
    }

    const sanitized = sanitizeRemoveStructurePayload(payload);
    if (!sanitized) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'invalid_payload',
        message: 'Invalid structure removal request.',
      });
      return;
    }

    const structure = state.structures.get(sanitized.structureId);
    if (!structure) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'not_found',
        message: 'Structure does not exist.',
        structureId: sanitized.structureId,
      });
      return;
    }

    if (getCoreStructureDefinition(structure.structureId)?.isCenterBase) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'disallowed_structure',
        message: 'The Medieval Keep cannot be removed.',
        structureId: sanitized.structureId,
      });
      return;
    }

    if (structure.ownerSessionId !== client.sessionId) {
      this.ctx.sendEvent(client, SERVER_EVENTS.BUILD_REJECTED, {
        reason: 'not_owner',
        message: 'Only the creator can remove this structure.',
        structureId: sanitized.structureId,
      });
      return;
    }

    state.structures.delete(sanitized.structureId);
    this.markDirty(true);
    const modeCtx = this.ctx.getModeContext();
    const modeHandler = this.ctx.getModeHandler();
    if (modeHandler.onStructuresBatchRemoved) {
      modeHandler.onStructuresBatchRemoved(modeCtx, client.sessionId, [structure]);
    } else {
      modeHandler.onStructureRemoved?.(modeCtx, structure);
    }
  }
}
