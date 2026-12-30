import type { Vec3 } from '../world';
import type { SpatialBoxGrid } from './spatialGrid';
import type { CapsuleCollider3D, WorldBox } from './types';

const SEGMENT_GRID_SCRATCH: WorldBox[] = [];

/**
 * Slab-method swept segment-vs-box intersection (AABB or oriented OBB, allocation-free).
 * Returns normalized hit fraction `t in [0, 1]` or `null` if no intersection.
 */
export function intersectSegmentBox(start: Vec3, end: Vec3, box: WorldBox): number | null {
  let sx = start.x;
  let sz = start.z;
  let ex = end.x;
  let ez = end.z;
  let bMinX = box.minX;
  let bMaxX = box.maxX;
  let bMinZ = box.minZ;
  let bMaxZ = box.maxZ;

  if (
    box.cosY !== undefined &&
    box.sinY !== undefined &&
    box.centerX !== undefined &&
    box.centerZ !== undefined &&
    box.halfWidth !== undefined &&
    box.halfDepth !== undefined
  ) {
    const rsx = start.x - box.centerX;
    const rsz = start.z - box.centerZ;
    const rex = end.x - box.centerX;
    const rez = end.z - box.centerZ;
    sx = rsx * box.cosY - rsz * box.sinY;
    sz = rsx * box.sinY + rsz * box.cosY;
    ex = rex * box.cosY - rez * box.sinY;
    ez = rex * box.sinY + rez * box.cosY;
    bMinX = -box.halfWidth;
    bMaxX = box.halfWidth;
    bMinZ = -box.halfDepth;
    bMaxZ = box.halfDepth;
  }

  const dx = ex - sx;
  const dy = end.y - start.y;
  const dz = ez - sz;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (sx < bMinX || sx > bMaxX) {
      return null;
    }
  } else {
    const invX = 1 / dx;
    let t1 = (bMinX - sx) * invX;
    let t2 = (bMaxX - sx) * invX;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) {
      return null;
    }
  }

  if (Math.abs(dy) < 1e-8) {
    if (start.y < box.minY || start.y > box.maxY) {
      return null;
    }
  } else {
    const invY = 1 / dy;
    let t1 = (box.minY - start.y) * invY;
    let t2 = (box.maxY - start.y) * invY;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) {
      return null;
    }
  }

  if (Math.abs(dz) < 1e-8) {
    if (sz < bMinZ || sz > bMaxZ) {
      return null;
    }
  } else {
    const invZ = 1 / dz;
    let t1 = (bMinZ - sz) * invZ;
    let t2 = (bMaxZ - sz) * invZ;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) {
      return null;
    }
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

/**
 * Swept segment-vs-vertical-capsule intersection approximated along the target cylinder.
 * Returns earliest normalized `t in [0, 1]` or `null`.
 */
export function intersectSegmentVerticalCapsule(
  start: Vec3,
  end: Vec3,
  capsule: CapsuleCollider3D
): number | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;

  const fx = start.x - capsule.x;
  const fz = start.z - capsule.z;
  const a = dx * dx + dz * dz;
  const r2 = capsule.radius * capsule.radius;

  if (a < 1e-8) {
    if (fx * fx + fz * fz > r2) {
      return null;
    }
    const minY = Math.min(start.y, end.y);
    const maxY = Math.max(start.y, end.y);
    return maxY >= capsule.bottomY && minY <= capsule.topY ? 0 : null;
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
  if (hitMaxY < capsule.bottomY || hitMinY > capsule.topY) {
    return null;
  }

  return tEnter;
}

export function findEarliestBoxHit(
  start: Vec3,
  end: Vec3,
  boxes: readonly WorldBox[],
  ignoreOwnerId?: string
): number | null {
  let bestT: number | null = null;
  for (const box of boxes) {
    if (ignoreOwnerId !== undefined && box.ownerId === ignoreOwnerId) {
      continue;
    }
    const t = intersectSegmentBox(start, end, box);
    if (t !== null && (bestT === null || t < bestT)) {
      bestT = t;
    }
  }
  return bestT;
}

export function findEarliestBoxHitInGrid(
  start: Vec3,
  end: Vec3,
  grid: SpatialBoxGrid,
  scratch: WorldBox[] = SEGMENT_GRID_SCRATCH,
  ignoreOwnerId?: string
): number | null {
  if (grid.size === 0) {
    return null;
  }
  grid.querySegment(start.x, start.z, end.x, end.z, scratch);
  return findEarliestBoxHit(start, end, scratch, ignoreOwnerId);
}

/**
 * Pulls a projectile muzzle spawn point back along the ray from actor center
 * whenever a thin wall intersects the segment so projectiles cannot spawn past the back face.
 */
export function clampMuzzleOriginToStructures(
  actorCenter: Vec3,
  muzzleOrigin: Vec3,
  boxes: readonly WorldBox[],
  boxGrid?: SpatialBoxGrid
): Vec3 {
  let hitT: number | null;
  if (boxGrid) {
    if (boxGrid.size === 0) {
      return muzzleOrigin;
    }
    hitT = findEarliestBoxHitInGrid(actorCenter, muzzleOrigin, boxGrid);
  } else {
    if (boxes.length === 0) {
      return muzzleOrigin;
    }
    hitT = findEarliestBoxHit(actorCenter, muzzleOrigin, boxes);
  }
  if (hitT === null) {
    return muzzleOrigin;
  }
  const safeT = Math.max(0, hitT * 0.85);
  return {
    x: actorCenter.x + (muzzleOrigin.x - actorCenter.x) * safeT,
    y: actorCenter.y + (muzzleOrigin.y - actorCenter.y) * safeT,
    z: actorCenter.z + (muzzleOrigin.z - actorCenter.z) * safeT,
  };
}
