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
