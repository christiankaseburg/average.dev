import {
  getBuildableColliderFootprint,
  getBuildableDefinition,
} from './buildableRegistry';
import { rotateLocalXZ, type WorldPoint2D } from './buildableSnap';
import type { BuildableDefinition, PlacedStructureSnapshot } from './types';

export interface BlockingCircle {
  x: number;
  z: number;
  radius: number;
}

export interface ObstacleCircle extends BlockingCircle {
  height: number;
  blocksMovement: boolean;
  blocksProjectiles: boolean;
}

const EPSILON = 1e-6;

/**
 * Exact inverse of rotateLocalXZ for Three.js right-handed Y-up rotation.
 * Transforms a world-space XZ point into the local frame of an object at
 * (originX, originZ) rotated around +Y by rotationY.
 */
export function worldToLocalXZ(
  wx: number,
  wz: number,
  originX: number,
  originZ: number,
  rotationY: number
): WorldPoint2D {
  const dx = wx - originX;
  const dz = wz - originZ;
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  return {
    x: dx * cos - dz * sin,
    z: dx * sin + dz * cos,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function doesCircleOverlapObb(
  cx: number,
  cz: number,
  radius: number,
  boxX: number,
  boxZ: number,
  boxRotY: number,
  halfW: number,
  halfD: number
): boolean {
  const local = worldToLocalXZ(cx, cz, boxX, boxZ, boxRotY);
  const clampedX = clamp(local.x, -halfW, halfW);
  const clampedZ = clamp(local.z, -halfD, halfD);
  const sepX = local.x - clampedX;
  const sepZ = local.z - clampedZ;
  const distSq = sepX * sepX + sepZ * sepZ;
  return distSq < radius * radius - EPSILON;
}

export function doesStructureOverlapAnyCircle(
  definition: BuildableDefinition,
  x: number,
  z: number,
  rotationY: number,
  circles: readonly BlockingCircle[]
): boolean {
  if (!definition.collision.blocksMovement || circles.length === 0) {
    return false;
  }
  const collider = getBuildableColliderFootprint(definition);
  const halfW = collider.width / 2;
  const halfD = collider.depth / 2;

  for (const circle of circles) {
    if (
      doesCircleOverlapObb(
        circle.x,
        circle.z,
        circle.radius,
        x,
        z,
        rotationY,
        halfW,
        halfD
      )
    ) {
      return true;
    }
  }
  return false;
}

function pushCircleOutOfStructure(
  curX: number,
  curZ: number,
  radius: number,
  structure: PlacedStructureSnapshot
): WorldPoint2D | null {
  const def = getBuildableDefinition(structure.buildableId);
  if (!def || !def.collision.blocksMovement) return null;

  const collider = getBuildableColliderFootprint(def);
  const halfW = collider.width / 2;
  const halfD = collider.depth / 2;
  const local = worldToLocalXZ(curX, curZ, structure.x, structure.z, structure.rotationY);
  const clampedX = clamp(local.x, -halfW, halfW);
  const clampedZ = clamp(local.z, -halfD, halfD);
  const sepX = local.x - clampedX;
  const sepZ = local.z - clampedZ;
  const distSq = sepX * sepX + sepZ * sepZ;

  let localPushX = 0;
  let localPushZ = 0;

  if (distSq > 0) {
    if (distSq >= radius * radius - EPSILON) return null;
    const dist = Math.sqrt(distSq);
    const pushDist = radius - dist;
    localPushX = (sepX / dist) * pushDist;
    localPushZ = (sepZ / dist) * pushDist;
  } else {
    // Circle center is inside the OBB; push out along the shallowest axis.
    const penX = halfW - Math.abs(local.x) + radius;
    const penZ = halfD - Math.abs(local.z) + radius;
    if (penX <= penZ) {
      localPushX = local.x >= 0 ? penX : -penX;
    } else {
      localPushZ = local.z >= 0 ? penZ : -penZ;
    }
  }

  const worldPush = rotateLocalXZ(localPushX, localPushZ, structure.rotationY);
  return {
    x: curX + worldPush.x,
    z: curZ + worldPush.z,
  };
}

export function resolveCircleVsStructures(
  x: number,
  z: number,
  radius: number,
  structures: readonly PlacedStructureSnapshot[],
  iterations = 3
): WorldPoint2D {
  let curX = x;
  let curZ = z;

  if (structures.length === 0 || radius <= 0) {
    return { x: curX, z: curZ };
  }

  for (let pass = 0; pass < iterations; pass += 1) {
    let pushed = false;
    for (const structure of structures) {
      const next = pushCircleOutOfStructure(curX, curZ, radius, structure);
      if (next) {
        curX = next.x;
        curZ = next.z;
        pushed = true;
      }
    }
    if (!pushed) break;
  }

  return { x: curX, z: curZ };
}

function slabAxisOverlap(
  origin: number,
  delta: number,
  minVal: number,
  maxVal: number,
  range: { tMin: number; tMax: number }
): boolean {
  if (Math.abs(delta) < EPSILON) {
    return origin >= minVal && origin <= maxVal;
  }
  const inv = 1 / delta;
  let t1 = (minVal - origin) * inv;
  let t2 = (maxVal - origin) * inv;
  if (t1 > t2) {
    const tmp = t1;
    t1 = t2;
    t2 = tmp;
  }
  range.tMin = Math.max(range.tMin, t1);
  range.tMax = Math.min(range.tMax, t2);
  return range.tMin <= range.tMax;
}

export function doesSegmentHitStructures(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  y: number,
  structures: readonly PlacedStructureSnapshot[],
  padRadius = 0
): boolean {
  for (const structure of structures) {
    const def = getBuildableDefinition(structure.buildableId);
    if (!def || !def.collision.blocksProjectiles) continue;

    const collider = getBuildableColliderFootprint(def);
    if (y > collider.height) continue;

    const halfW = collider.width / 2 + padRadius;
    const halfD = collider.depth / 2 + padRadius;
    const p0 = worldToLocalXZ(prevX, prevZ, structure.x, structure.z, structure.rotationY);
    const p1 = worldToLocalXZ(nextX, nextZ, structure.x, structure.z, structure.rotationY);

    const range = { tMin: 0, tMax: 1 };
    const hitX = slabAxisOverlap(p0.x, p1.x - p0.x, -halfW, halfW, range);
    if (!hitX) continue;
    const hitZ = slabAxisOverlap(p0.z, p1.z - p0.z, -halfD, halfD, range);
    if (hitZ) return true;
  }

  return false;
}

/**
 * Returns the closest movement-blocking structure intersected by a 2D XZ segment.
 * Unlike `doesSegmentHitStructures`, this checks `blocksMovement` so low fences
 * (which allow arrows over them) are still detected by NPC pathing/breaching AI.
 */
export function findFirstBlockingStructureOnSegment(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  structures: readonly PlacedStructureSnapshot[],
  padRadius = 0
): PlacedStructureSnapshot | null {
  let closest: PlacedStructureSnapshot | null = null;
  let closestT = Infinity;

  for (const structure of structures) {
    const def = getBuildableDefinition(structure.buildableId);
    if (!def || !def.collision.blocksMovement) continue;

    const collider = getBuildableColliderFootprint(def);
    const halfW = collider.width / 2 + padRadius;
    const halfD = collider.depth / 2 + padRadius;
    const p0 = worldToLocalXZ(x0, z0, structure.x, structure.z, structure.rotationY);
    const p1 = worldToLocalXZ(x1, z1, structure.x, structure.z, structure.rotationY);

    const range = { tMin: 0, tMax: 1 };
    const hitX = slabAxisOverlap(p0.x, p1.x - p0.x, -halfW, halfW, range);
    if (!hitX) continue;
    const hitZ = slabAxisOverlap(p0.z, p1.z - p0.z, -halfD, halfD, range);
    if (!hitZ) continue;

    if (range.tMin < closestT) {
      closestT = range.tMin;
      closest = structure;
    }
  }

  return closest;
}

/**
 * Shortest distance in XZ from a point to a structure's oriented bounding box edge.
 * Returns 0 when the point is inside the footprint.
 */
export function distancePointToStructureEdge(
  x: number,
  z: number,
  structure: PlacedStructureSnapshot
): number {
  const def = getBuildableDefinition(structure.buildableId);
  if (!def) return Infinity;

  const collider = getBuildableColliderFootprint(def);
  const halfW = collider.width / 2;
  const halfD = collider.depth / 2;
  const local = worldToLocalXZ(x, z, structure.x, structure.z, structure.rotationY);
  const clampedX = clamp(local.x, -halfW, halfW);
  const clampedZ = clamp(local.z, -halfD, halfD);
  return Math.hypot(local.x - clampedX, local.z - clampedZ);
}

/**
 * Resolves a moving circular actor against movement-blocking circular obstacles
 * (e.g., tree trunks, boulders, ruin pillars).
 */
export function resolveCircleVsObstacles(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly ObstacleCircle[],
  iterations = 3
): WorldPoint2D {
  let curX = x;
  let curZ = z;

  if (obstacles.length === 0 || radius <= 0) {
    return { x: curX, z: curZ };
  }

  for (let pass = 0; pass < iterations; pass += 1) {
    let pushed = false;
    for (const obs of obstacles) {
      if (!obs.blocksMovement || obs.radius <= 0) continue;
      const dx = curX - obs.x;
      const dz = curZ - obs.z;
      const minDist = radius + obs.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDist * minDist - EPSILON) continue;

      if (distSq > EPSILON) {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        curX += (dx / dist) * push;
        curZ += (dz / dist) * push;
      } else {
        curX += minDist;
      }
      pushed = true;
    }
    if (!pushed) break;
  }

  return { x: curX, z: curZ };
}

/**
 * Checks whether a swept 2D XZ projectile segment at height `y` hits any
 * projectile-blocking circular obstacle whose height reaches or exceeds `y`.
 */
export function doesSegmentHitObstacles(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  y: number,
  obstacles: readonly ObstacleCircle[],
  padRadius = 0
): boolean {
  const moveX = nextX - prevX;
  const moveZ = nextZ - prevZ;
  const segLenSq = moveX * moveX + moveZ * moveZ;

  for (const obs of obstacles) {
    if (!obs.blocksProjectiles || y > obs.height || obs.radius <= 0) continue;
    const effectiveRadius = obs.radius + padRadius;
    const t =
      segLenSq > EPSILON
        ? clamp(
            ((obs.x - prevX) * moveX + (obs.z - prevZ) * moveZ) / segLenSq,
            0,
            1
          )
        : 0;
    const closestX = prevX + t * moveX;
    const closestZ = prevZ + t * moveZ;
    const dx = obs.x - closestX;
    const dz = obs.z - closestZ;
    if (dx * dx + dz * dz <= effectiveRadius * effectiveRadius + EPSILON) {
      return true;
    }
  }

  return false;
}
