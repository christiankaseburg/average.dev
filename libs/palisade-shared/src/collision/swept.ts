import type { Vec3 } from '../world';
import type { CapsuleCollider3D, WorldBox } from './types';

/**
 * Slab-method swept segment-vs-AABB intersection.
 * Returns normalized hit fraction `t in [0, 1]` or `null` if no intersection.
 */
export function intersectSegmentBox(start: Vec3, end: Vec3, box: WorldBox): number | null {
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
  boxes: readonly WorldBox[]
): number | null {
  let bestT: number | null = null;
  for (const box of boxes) {
    const t = intersectSegmentBox(start, end, box);
    if (t !== null && (bestT === null || t < bestT)) {
      bestT = t;
    }
  }
  return bestT;
}

/**
 * Pulls a projectile muzzle spawn point back along the ray from actor center
 * whenever a thin wall intersects the segment so projectiles cannot spawn past the back face.
 */
export function clampMuzzleOriginToStructures(
  actorCenter: Vec3,
  muzzleOrigin: Vec3,
  boxes: readonly WorldBox[]
): Vec3 {
  if (boxes.length === 0) {
    return muzzleOrigin;
  }
  const hitT = findEarliestBoxHit(actorCenter, muzzleOrigin, boxes);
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
