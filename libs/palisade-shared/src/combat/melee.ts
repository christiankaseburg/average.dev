import type { StructureSnapshot } from '../building';
import {
  buildStructureColliders,
  findEarliestBoxHit,
  findEarliestBoxHitInGrid,
  type SpatialBoxGrid,
  type WorldBox,
} from '../collision';
import type { Vec3 } from '../world';
import type { CombatantTarget, MeleeHitSpec, MeleeTargetHit } from './types';

export interface MeleeAttackerState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly aimYaw: number;
}

/**
 * Evaluates a deterministic forward-cone melee attack against alive targets
 * while preventing hits through placed solid structures or solid map obstacles.
 */
export function resolveMeleeAttack(
  attacker: MeleeAttackerState,
  spec: MeleeHitSpec,
  targets: readonly CombatantTarget[],
  structures: readonly StructureSnapshot[],
  environmentBoxes: readonly WorldBox[] = [],
  solidBoxGrid?: SpatialBoxGrid
): MeleeTargetHit[] {
  const fwdX = Math.sin(attacker.aimYaw);
  const fwdZ = Math.cos(attacker.aimYaw);
  let boxes: readonly WorldBox[] = [];
  if (!solidBoxGrid) {
    const structureBoxes = structures.length > 0 ? buildStructureColliders(structures) : [];
    boxes =
      environmentBoxes.length > 0
        ? [...structureBoxes, ...environmentBoxes]
        : structureBoxes;
  }
  const origin: Vec3 = { x: attacker.x, y: attacker.y + 0.65, z: attacker.z };
  const knockback = spec.knockbackSpeed ?? 2.0;
  const hits: MeleeTargetHit[] = [];

  for (const target of targets) {
    if (!target.alive || target.id === attacker.id) {
      continue;
    }
    const dx = target.x - attacker.x;
    const dz = target.z - attacker.z;
    const dist = Math.hypot(dx, dz);
    if (dist > spec.rangeMeters + target.radius) {
      continue;
    }

    const dirX = dist > 1e-4 ? dx / dist : fwdX;
    const dirZ = dist > 1e-4 ? dz / dist : fwdZ;
    const dot = dirX * fwdX + dirZ * fwdZ;
    if (dist > target.radius + 0.25 && dot < spec.halfArcCos) {
      continue;
    }

    const targetChest: Vec3 = { x: target.x, y: target.y + 0.65, z: target.z };
    const occluded = solidBoxGrid
      ? solidBoxGrid.size > 0 && findEarliestBoxHitInGrid(origin, targetChest, solidBoxGrid) !== null
      : boxes.length > 0 && findEarliestBoxHit(origin, targetChest, boxes) !== null;
    if (occluded) {
      continue;
    }

    hits.push({
      targetId: target.id,
      targetKind: target.kind,
      damage: spec.damage,
      knockbackVx: dirX * knockback,
      knockbackVz: dirZ * knockback,
      hitPosition: {
        x: target.x - dirX * target.radius * 0.4,
        y: target.y + 0.75,
        z: target.z - dirZ * target.radius * 0.4,
      },
    });
  }

  return hits;
}
