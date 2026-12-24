import { DOWNHILL, type Collider } from '@average.dev/jolly-jammin-shared';
import type { TransformBuffer } from '../../../state/transformBuffer';
import type { AvatarPose } from '../poses';

/** Writes the interpolated server pose for `sessionId` into `pose`. Returns false if unknown. */
export function writeInterpolatedPose(
  transforms: TransformBuffer,
  sessionId: string,
  pose: AvatarPose,
  renderTime: number,
): boolean {
  const s = transforms.sample(`p:${sessionId}`, renderTime);
  if (!s) {
    pose.valid = false;
    return false;
  }
  pose.valid = true;
  pose.x = s.x;
  pose.y = s.y;
  pose.z = s.z;
  pose.rotY = s.rotY;
  pose.vx = s.vx;
  pose.vz = s.vz;
  pose.anim = s.anim;
  pose.active = s.active;
  pose.grounded = s.anim !== 'jump' && s.anim !== 'fall';
  pose.driftDir = s.racer?.driftDir ?? 0;
  pose.driftCharge = s.racer?.driftCharge ?? 0;
  pose.tucking = Math.hypot(s.vx, s.vz) > DOWNHILL.baseSpeed + 2.5 && (s.racer?.boostLeft ?? 0) <= 0;
  return true;
}

const STEP_UP = 0.35;

/**
 * Height of the highest active box top under (x, z) that is at or below `maxY + STEP_UP`.
 * Returns -Infinity when there is nothing to stand on (used for blob shadows).
 */
export function groundHeightAt(colliders: readonly Collider[], x: number, z: number, maxY: number): number {
  let best = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < colliders.length; i += 1) {
    const c = colliders[i];
    if (!c.active || c.kind !== 'box') continue;
    if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
    if (c.maxY <= maxY + STEP_UP && c.maxY > best) best = c.maxY;
  }
  return best;
}
