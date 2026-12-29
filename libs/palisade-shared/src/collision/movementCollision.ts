import type { SpatialBoxGrid } from './spatialGrid';
import type { CircleCollider2D, HorizontalPoint2D, WorldBox } from './types';

interface PushVector2D {
  readonly pushX: number;
  readonly pushZ: number;
  readonly penetration: number;
}

export type HorizontalBoundsClamp = (x: number, z: number) => HorizontalPoint2D;

const SOLVER_PASSES = 3;
const MAX_BOX_STEPS_PER_PASS = 6;
const EPSILON_SQ = 1e-8;
const CANDIDATE_BOXES_SCRATCH: WorldBox[] = [];

/**
 * Returns true if a horizontal circle overlaps the XZ projection of a WorldBox.
 */
export function doesCircleOverlapBox2D(
  x: number,
  z: number,
  radius: number,
  box: WorldBox
): boolean {
  const closestX = Math.max(box.minX, Math.min(box.maxX, x));
  const closestZ = Math.max(box.minZ, Math.min(box.maxZ, z));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

/**
 * Computes the minimum translation vector pushing a horizontal circle out of a WorldBox.
 * When the circle center sits strictly inside the box (e.g. a structure placed over a player),
 * pushes cleanly out through the nearest face by `minFaceDist + radius`.
 */
export function computeCircleBoxPush2D(
  x: number,
  z: number,
  radius: number,
  box: WorldBox
): PushVector2D | null {
  const closestX = Math.max(box.minX, Math.min(box.maxX, x));
  const closestZ = Math.max(box.minZ, Math.min(box.maxZ, z));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return null;
  }

  if (distSq > EPSILON_SQ) {
    const dist = Math.sqrt(distSq);
    const penetration = radius - dist;
    return {
      pushX: (dx / dist) * penetration,
      pushZ: (dz / dist) * penetration,
      penetration,
    };
  }

  // Deep penetration (center inside or flush on box face): pick nearest exit face
  const penLeft = x - box.minX;
  const penRight = box.maxX - x;
  const penNorth = z - box.minZ;
  const penSouth = box.maxZ - z;
  const minPen = Math.min(penLeft, penRight, penNorth, penSouth);
  const pushDist = minPen + radius;

  if (minPen === penLeft) {
    return { pushX: -pushDist, pushZ: 0, penetration: pushDist };
  }
  if (minPen === penRight) {
    return { pushX: pushDist, pushZ: 0, penetration: pushDist };
  }
  if (minPen === penNorth) {
    return { pushX: 0, pushZ: -pushDist, penetration: pushDist };
  }
  return { pushX: 0, pushZ: pushDist, penetration: pushDist };
}

function findDeepestBoxPush(
  x: number,
  z: number,
  radius: number,
  boxes: readonly WorldBox[]
): PushVector2D | null {
  let deepest: PushVector2D | null = null;
  for (const box of boxes) {
    const push = computeCircleBoxPush2D(x, z, radius, box);
    if (push && (!deepest || push.penetration > deepest.penetration)) {
      deepest = push;
    }
  }
  return deepest;
}

function resolveCircleOverlap(
  px: number,
  pz: number,
  radius: number,
  circle: CircleCollider2D
): { x: number; z: number; moved: boolean } {
  const dx = px - circle.x;
  const dz = pz - circle.z;
  const minDist = radius + circle.radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return { x: px, z: pz, moved: false };
  }
  if (distSq < EPSILON_SQ) {
    return { x: px + minDist, z: pz, moved: true };
  }
  const dist = Math.sqrt(distSq);
  const overlap = minDist - dist;
  return {
    x: px + (dx / dist) * overlap,
    z: pz + (dz / dist) * overlap,
    moved: true,
  };
}

/**
 * Resolves horizontal overlap between a circle and solid actors + WorldBoxes + static circles.
 * Boxes and static circles resolve AFTER dynamic actors so face normals always win
 * over collinear tile-seam corners and actors cannot shove each other into walls or trees.
 */
export function resolvePositionAgainstColliders(
  x: number,
  z: number,
  radius: number,
  boxes: readonly WorldBox[],
  actors: readonly CircleCollider2D[],
  clampBounds?: HorizontalBoundsClamp,
  staticCircles: readonly CircleCollider2D[] = [],
  boxGrid?: SpatialBoxGrid
): HorizontalPoint2D {
  let px = x;
  let pz = z;
  const boxSteps = boxGrid
    ? MAX_BOX_STEPS_PER_PASS
    : Math.min(boxes.length, MAX_BOX_STEPS_PER_PASS);

  for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
    let moved = false;

    for (const actor of actors) {
      const next = resolveCircleOverlap(px, pz, radius, actor);
      if (next.moved) {
        px = next.x;
        pz = next.z;
        moved = true;
      }
    }

    for (const staticCircle of staticCircles) {
      const next = resolveCircleOverlap(px, pz, radius, staticCircle);
      if (next.moved) {
        px = next.x;
        pz = next.z;
        moved = true;
      }
    }

    for (let step = 0; step < boxSteps; step += 1) {
      const activeBoxes = boxGrid
        ? boxGrid.queryPointRadius(px, pz, radius + 0.5, CANDIDATE_BOXES_SCRATCH)
        : boxes;
      const push = findDeepestBoxPush(px, pz, radius, activeBoxes);
      if (!push) {
        break;
      }
      px += push.pushX;
      pz += push.pushZ;
      moved = true;
    }

    if (clampBounds) {
      const clamped = clampBounds(px, pz);
      if (clamped.x !== px || clamped.z !== pz) {
        px = clamped.x;
        pz = clamped.z;
        moved = true;
      }
    }

    if (!moved) {
      break;
    }
  }

  return { x: px, z: pz };
}

/**
 * Sub-stepped horizontal circle movement resolver that prevents tunneling through
 * thin walls (e.g. 0.34m palisade segments) even during slow frames (`dt = 0.1s`).
 */
export function stepSweptCircleMovement(
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number,
  radius: number,
  boxes: readonly WorldBox[],
  actors: readonly CircleCollider2D[],
  clampBounds?: HorizontalBoundsClamp,
  staticCircles: readonly CircleCollider2D[] = [],
  boxGrid?: SpatialBoxGrid
): HorizontalPoint2D {
  const totalDx = targetX - startX;
  const totalDz = targetZ - startZ;
  const moveDist = Math.hypot(totalDx, totalDz);
  const maxStep = Math.max(0.15, radius * 0.5);
  const subSteps = Math.max(1, Math.min(8, Math.ceil(moveDist / maxStep)));

  const stepDx = totalDx / subSteps;
  const stepDz = totalDz / subSteps;
  let px = startX;
  let pz = startZ;

  for (let i = 0; i < subSteps; i += 1) {
    const resolved = resolvePositionAgainstColliders(
      px + stepDx,
      pz + stepDz,
      radius,
      boxes,
      actors,
      clampBounds,
      staticCircles,
      boxGrid
    );
    px = resolved.x;
    pz = resolved.z;
  }

  return { x: px, z: pz };
}
