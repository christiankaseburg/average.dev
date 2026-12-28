import {
  computeOccupiedCellRange,
  getStructureDefinition,
  type StructureSnapshot,
} from '../building';
import { WORLD_GRID_CONFIG, type Vec3 } from '../world';

export interface WorldAabb {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * Derives world-space collision AABBs for placed structures from shared grid specs.
 */
export function buildStructureAabbs(structures: readonly StructureSnapshot[]): WorldAabb[] {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  const boxes: WorldAabb[] = [];
  for (const s of structures) {
    const def = getStructureDefinition(s.structureId);
    if (!def) {
      continue;
    }
    const range = computeOccupiedCellRange(def, s.x, s.z, s.rotationY);
    boxes.push({
      minX: range.minX * cellSize,
      maxX: range.maxX * cellSize,
      minY: 0,
      maxY: Math.max(0.1, def.dimensions.height),
      minZ: range.minZ * cellSize,
      maxZ: range.maxZ * cellSize,
    });
  }
  return boxes;
}

/**
 * Slab-method swept segment-vs-AABB intersection.
 * Returns normalized hit fraction `t in [0, 1]` or `null` if no intersection.
 */
export function intersectSegmentAabb(start: Vec3, end: Vec3, box: WorldAabb): number | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;

  let tMin = 0;
  let tMax = 1;

  const axes: readonly [number, number, number, number][] = [
    [start.x, dx, box.minX, box.maxX],
    [start.y, dy, box.minY, box.maxY],
    [start.z, dz, box.minZ, box.maxZ],
  ];

  for (const [origin, delta, minBound, maxBound] of axes) {
    if (Math.abs(delta) < 1e-8) {
      if (origin < minBound || origin > maxBound) {
        return null;
      }
      continue;
    }
    const inv = 1 / delta;
    let t1 = (minBound - origin) * inv;
    let t2 = (maxBound - origin) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) {
      return null;
    }
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

/**
 * Swept segment-vs-vertical-capsule intersection approximated along the target cylinder.
 * Treats the target center as `(cx, [cy0..cy1], cz)` with radius `r`.
 * Returns earliest normalized `t in [0, 1]` or `null`.
 */
export function intersectSegmentTargetCapsule(
  start: Vec3,
  end: Vec3,
  cx: number,
  cyBottom: number,
  cyTop: number,
  cz: number,
  radius: number
): number | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;

  const fx = start.x - cx;
  const fz = start.z - cz;
  const a = dx * dx + dz * dz;
  const r2 = radius * radius;

  if (a < 1e-8) {
    if (fx * fx + fz * fz > r2) {
      return null;
    }
    const minY = Math.min(start.y, end.y);
    const maxY = Math.max(start.y, end.y);
    return maxY >= cyBottom && minY <= cyTop ? 0 : null;
  }

  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - r2;
  const disc = b * b - 4 * a * c;
  if (disc < 0) {
    return null;
  }

  const sqrtDisc = Math.sqrt(disc);
  const tEnter = Math.max(0, (-b - sqrtDisc) / (2 * a));
  const tExit = Math.min(1, (-b + sqrtDisc) / (2 * a));
  if (tEnter > tExit) {
    return null;
  }

  const yAtEnter = start.y + dy * tEnter;
  const yAtExit = start.y + dy * tExit;
  const hitMinY = Math.min(yAtEnter, yAtExit);
  const hitMaxY = Math.max(yAtEnter, yAtExit);
  if (hitMaxY < cyBottom || hitMinY > cyTop) {
    return null;
  }

  return tEnter;
}

export function findEarliestStructureHit(
  start: Vec3,
  end: Vec3,
  boxes: readonly WorldAabb[]
): number | null {
  let bestT: number | null = null;
  for (const box of boxes) {
    const t = intersectSegmentAabb(start, end, box);
    if (t !== null && (bestT === null || t < bestT)) {
      bestT = t;
    }
  }
  return bestT;
}
