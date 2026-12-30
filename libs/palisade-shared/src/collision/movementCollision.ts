import type { SpatialBoxGrid, SpatialCircleGrid } from './spatialGrid';
import type { CircleCollider2D, HorizontalPoint2D, WorldBox } from './types';

interface PushVector2D {
  readonly pushX: number;
  readonly pushZ: number;
  readonly penetration: number;
}

interface MutablePushVector2D {
  pushX: number;
  pushZ: number;
  penetration: number;
}

interface MutablePoint2D {
  x: number;
  z: number;
}

export type HorizontalBoundsClamp = (x: number, z: number) => HorizontalPoint2D;

export interface ResolveCollisionOptions {
  readonly excludeActorId?: string;
  readonly staticCircleGrid?: SpatialCircleGrid;
}

const SOLVER_PASSES = 3;
const MAX_BOX_STEPS_PER_PASS = 6;
const EPSILON_SQ = 1e-8;
const CANDIDATE_BOXES_SCRATCH: WorldBox[] = [];
const CANDIDATE_CIRCLES_SCRATCH: CircleCollider2D[] = [];
const BOX_PUSH_SCRATCH: MutablePushVector2D = { pushX: 0, pushZ: 0, penetration: 0 };
const POS_SCRATCH: MutablePoint2D = { x: 0, z: 0 };

function isOrientedBox(
  box: WorldBox
): box is WorldBox & {
  centerX: number;
  centerZ: number;
  halfWidth: number;
  halfDepth: number;
  cosY: number;
  sinY: number;
} {
  return (
    box.cosY !== undefined &&
    box.sinY !== undefined &&
    box.centerX !== undefined &&
    box.centerZ !== undefined &&
    box.halfWidth !== undefined &&
    box.halfDepth !== undefined
  );
}

function computeLocalBoxPush(
  lx: number,
  lz: number,
  halfW: number,
  halfD: number,
  radius: number,
  out: MutablePushVector2D
): boolean {
  const closestX = lx < -halfW ? -halfW : lx > halfW ? halfW : lx;
  const closestZ = lz < -halfD ? -halfD : lz > halfD ? halfD : lz;
  const dx = lx - closestX;
  const dz = lz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) {
    return false;
  }

  if (distSq > EPSILON_SQ) {
    const dist = Math.sqrt(distSq);
    const penetration = radius - dist;
    const scale = penetration / dist;
    out.pushX = dx * scale;
    out.pushZ = dz * scale;
    out.penetration = penetration;
    return true;
  }

  const penLeft = lx + halfW;
  const penRight = halfW - lx;
  const penNorth = lz + halfD;
  const penSouth = halfD - lz;
  const minPen = Math.min(penLeft, penRight, penNorth, penSouth);
  const penetration = minPen + radius;
  if (minPen === penLeft) {
    out.pushX = -penetration;
    out.pushZ = 0;
  } else if (minPen === penRight) {
    out.pushX = penetration;
    out.pushZ = 0;
  } else if (minPen === penNorth) {
    out.pushX = 0;
    out.pushZ = -penetration;
  } else {
    out.pushX = 0;
    out.pushZ = penetration;
  }
  out.penetration = penetration;
  return true;
}

/**
 * Returns true if a horizontal circle overlaps the XZ projection of a WorldBox (AABB or OBB).
 */
export function doesCircleOverlapBox2D(
  x: number,
  z: number,
  radius: number,
  box: WorldBox
): boolean {
  if (isOrientedBox(box)) {
    const relX = x - box.centerX;
    const relZ = z - box.centerZ;
    const lx = relX * box.cosY - relZ * box.sinY;
    const lz = relX * box.sinY + relZ * box.cosY;
    const closestX = Math.max(-box.halfWidth, Math.min(box.halfWidth, lx));
    const closestZ = Math.max(-box.halfDepth, Math.min(box.halfDepth, lz));
    const dx = lx - closestX;
    const dz = lz - closestZ;
    return dx * dx + dz * dz < radius * radius;
  }
  const closestX = Math.max(box.minX, Math.min(box.maxX, x));
  const closestZ = Math.max(box.minZ, Math.min(box.maxZ, z));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

/**
 * Computes the minimum translation vector pushing a horizontal circle out of a WorldBox (AABB or OBB).
 * When the circle center sits strictly inside the box (e.g. a structure placed over a player),
 * pushes cleanly out through the nearest face by `minFaceDist + radius`.
 */
export function computeCircleBoxPush2D(
  x: number,
  z: number,
  radius: number,
  box: WorldBox
): PushVector2D | null {
  if (isOrientedBox(box)) {
    const relX = x - box.centerX;
    const relZ = z - box.centerZ;
    const lx = relX * box.cosY - relZ * box.sinY;
    const lz = relX * box.sinY + relZ * box.cosY;
    const localPush: MutablePushVector2D = { pushX: 0, pushZ: 0, penetration: 0 };
    if (!computeLocalBoxPush(lx, lz, box.halfWidth, box.halfDepth, radius, localPush)) {
      return null;
    }
    return {
      pushX: localPush.pushX * box.cosY + localPush.pushZ * box.sinY,
      pushZ: -localPush.pushX * box.sinY + localPush.pushZ * box.cosY,
      penetration: localPush.penetration,
    };
  }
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

const LOCAL_PUSH_SCRATCH: MutablePushVector2D = { pushX: 0, pushZ: 0, penetration: 0 };

function findDeepestBoxPushInPlace(
  x: number,
  z: number,
  radius: number,
  boxes: readonly WorldBox[],
  out: MutablePushVector2D
): boolean {
  let found = false;
  let bestPen = 0;
  let bestX = 0;
  let bestZ = 0;
  const r2 = radius * radius;

  for (let i = 0; i < boxes.length; i += 1) {
    const box = boxes[i];
    let pushX: number;
    let pushZ: number;
    let penetration: number;

    if (isOrientedBox(box)) {
      const relX = x - box.centerX;
      const relZ = z - box.centerZ;
      const lx = relX * box.cosY - relZ * box.sinY;
      const lz = relX * box.sinY + relZ * box.cosY;
      if (!computeLocalBoxPush(lx, lz, box.halfWidth, box.halfDepth, radius, LOCAL_PUSH_SCRATCH)) {
        continue;
      }
      pushX = LOCAL_PUSH_SCRATCH.pushX * box.cosY + LOCAL_PUSH_SCRATCH.pushZ * box.sinY;
      pushZ = -LOCAL_PUSH_SCRATCH.pushX * box.sinY + LOCAL_PUSH_SCRATCH.pushZ * box.cosY;
      penetration = LOCAL_PUSH_SCRATCH.penetration;
    } else {
      const closestX = x < box.minX ? box.minX : x > box.maxX ? box.maxX : x;
      const closestZ = z < box.minZ ? box.minZ : z > box.maxZ ? box.maxZ : z;
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= r2) {
        continue;
      }

      if (distSq > EPSILON_SQ) {
        const dist = Math.sqrt(distSq);
        penetration = radius - dist;
        const scale = penetration / dist;
        pushX = dx * scale;
        pushZ = dz * scale;
      } else {
        const penLeft = x - box.minX;
        const penRight = box.maxX - x;
        const penNorth = z - box.minZ;
        const penSouth = box.maxZ - z;
        const minPen = Math.min(penLeft, penRight, penNorth, penSouth);
        penetration = minPen + radius;
        if (minPen === penLeft) {
          pushX = -penetration;
          pushZ = 0;
        } else if (minPen === penRight) {
          pushX = penetration;
          pushZ = 0;
        } else if (minPen === penNorth) {
          pushX = 0;
          pushZ = -penetration;
        } else {
          pushX = 0;
          pushZ = penetration;
        }
      }
    }

    if (!found || penetration > bestPen) {
      found = true;
      bestPen = penetration;
      bestX = pushX;
      bestZ = pushZ;
    }
  }

  if (!found) {
    return false;
  }
  out.pushX = bestX;
  out.pushZ = bestZ;
  out.penetration = bestPen;
  return true;
}

function resolveCircleOverlapInPlace(
  pos: MutablePoint2D,
  radius: number,
  circle: CircleCollider2D
): boolean {
  const dx = pos.x - circle.x;
  const dz = pos.z - circle.z;
  const minDist = radius + circle.radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return false;
  }
  if (distSq < EPSILON_SQ) {
    pos.x += minDist;
    return true;
  }
  const dist = Math.sqrt(distSq);
  const scale = (minDist - dist) / dist;
  pos.x += dx * scale;
  pos.z += dz * scale;
  return true;
}

function resolvePositionInPlace(
  pos: MutablePoint2D,
  radius: number,
  boxes: readonly WorldBox[],
  actors: readonly CircleCollider2D[],
  clampBounds?: HorizontalBoundsClamp | number,
  staticCircles: readonly CircleCollider2D[] = [],
  boxGrid?: SpatialBoxGrid,
  options?: ResolveCollisionOptions
): void {
  const excludeActorId = options?.excludeActorId;
  const staticCircleGrid = options?.staticCircleGrid;
  const boxSteps = boxGrid
    ? MAX_BOX_STEPS_PER_PASS
    : Math.min(boxes.length, MAX_BOX_STEPS_PER_PASS);

  for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
    let moved = false;

    for (let i = 0; i < actors.length; i += 1) {
      const actor = actors[i];
      if (excludeActorId !== undefined && actor.id === excludeActorId) {
        continue;
      }
      if (resolveCircleOverlapInPlace(pos, radius, actor)) {
        moved = true;
      }
    }

    const activeStaticCircles = staticCircleGrid
      ? staticCircleGrid.queryPointRadius(
          pos.x,
          pos.z,
          radius + 0.5,
          CANDIDATE_CIRCLES_SCRATCH
        )
      : staticCircles;
    for (let i = 0; i < activeStaticCircles.length; i += 1) {
      if (resolveCircleOverlapInPlace(pos, radius, activeStaticCircles[i])) {
        moved = true;
      }
    }

    for (let step = 0; step < boxSteps; step += 1) {
      const activeBoxes = boxGrid
        ? boxGrid.queryPointRadius(pos.x, pos.z, radius + 0.5, CANDIDATE_BOXES_SCRATCH)
        : boxes;
      if (!findDeepestBoxPushInPlace(pos.x, pos.z, radius, activeBoxes, BOX_PUSH_SCRATCH)) {
        break;
      }
      pos.x += BOX_PUSH_SCRATCH.pushX;
      pos.z += BOX_PUSH_SCRATCH.pushZ;
      moved = true;
    }

    if (typeof clampBounds === 'number') {
      const clampedX = Math.max(-clampBounds, Math.min(clampBounds, pos.x));
      const clampedZ = Math.max(-clampBounds, Math.min(clampBounds, pos.z));
      if (clampedX !== pos.x || clampedZ !== pos.z) {
        pos.x = clampedX;
        pos.z = clampedZ;
        moved = true;
      }
    } else if (clampBounds) {
      const clamped = clampBounds(pos.x, pos.z);
      if (clamped.x !== pos.x || clamped.z !== pos.z) {
        pos.x = clamped.x;
        pos.z = clamped.z;
        moved = true;
      }
    }

    if (!moved) {
      break;
    }
  }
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
  clampBounds?: HorizontalBoundsClamp | number,
  staticCircles: readonly CircleCollider2D[] = [],
  boxGrid?: SpatialBoxGrid,
  options?: ResolveCollisionOptions
): HorizontalPoint2D {
  POS_SCRATCH.x = x;
  POS_SCRATCH.z = z;
  resolvePositionInPlace(
    POS_SCRATCH,
    radius,
    boxes,
    actors,
    clampBounds,
    staticCircles,
    boxGrid,
    options
  );
  return { x: POS_SCRATCH.x, z: POS_SCRATCH.z };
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
  clampBounds?: HorizontalBoundsClamp | number,
  staticCircles: readonly CircleCollider2D[] = [],
  boxGrid?: SpatialBoxGrid,
  options?: ResolveCollisionOptions
): HorizontalPoint2D {
  const totalDx = targetX - startX;
  const totalDz = targetZ - startZ;
  const moveDist = Math.hypot(totalDx, totalDz);
  const maxStep = Math.max(0.15, radius * 0.5);
  const subSteps = Math.max(1, Math.min(8, Math.ceil(moveDist / maxStep)));

  const stepDx = totalDx / subSteps;
  const stepDz = totalDz / subSteps;
  POS_SCRATCH.x = startX;
  POS_SCRATCH.z = startZ;

  for (let i = 0; i < subSteps; i += 1) {
    POS_SCRATCH.x += stepDx;
    POS_SCRATCH.z += stepDz;
    resolvePositionInPlace(
      POS_SCRATCH,
      radius,
      boxes,
      actors,
      clampBounds,
      staticCircles,
      boxGrid,
      options
    );
  }

  return { x: POS_SCRATCH.x, z: POS_SCRATCH.z };
}
