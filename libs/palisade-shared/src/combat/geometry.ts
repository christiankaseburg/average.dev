import {
  buildStructureColliders,
  findEarliestBoxHit,
  intersectSegmentBox,
  intersectSegmentVerticalCapsule,
  type WorldBox,
} from '../collision';
import type { Vec3 } from '../world';

export type WorldAabb = WorldBox;

export const buildStructureAabbs = buildStructureColliders;
export const intersectSegmentAabb = intersectSegmentBox;
export const findEarliestStructureHit = findEarliestBoxHit;

/**
 * Swept segment-vs-vertical-capsule intersection approximated along the target cylinder.
 * Delegates to the shared collision module primitive.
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
  return intersectSegmentVerticalCapsule(start, end, {
    x: cx,
    bottomY: cyBottom,
    topY: cyTop,
    z: cz,
    radius,
  });
}
