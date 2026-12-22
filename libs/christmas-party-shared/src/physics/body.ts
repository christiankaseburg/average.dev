import {
  GETUP_SECONDS,
  KNOCKDOWN_IMPULSE,
  KNOCKDOWN_POP,
  KNOCKDOWN_SECONDS,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
} from './constants';
import type { HazardShape } from './colliders';
import type { PlayerAnimState } from '../types';

/** Sentinel timestamp meaning "never happened" (keeps fresh bodies out of knockdown/get-up windows). */
export const NEVER = -1e9;

/** Feet-position kinematic body for a player. Times are simulation seconds. */
export interface PlayerBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Facing angle around Y. Forward = (sin, cos) in XZ. */
  faceY: number;
  grounded: boolean;
  knockedUntil: number;
  stunUntil: number;
  pushCooldownUntil: number;
  pushAnimUntil: number;
}

export function createBody(x = 0, y = 0, z = 0, faceY = 0): PlayerBody {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    faceY,
    grounded: false,
    knockedUntil: NEVER,
    stunUntil: NEVER,
    pushCooldownUntil: NEVER,
    pushAnimUntil: NEVER,
  };
}

export function teleportBody(body: PlayerBody, x: number, y: number, z: number, faceY = body.faceY): void {
  body.x = x;
  body.y = y;
  body.z = z;
  body.vx = 0;
  body.vy = 0;
  body.vz = 0;
  body.faceY = faceY;
  body.grounded = false;
  body.knockedUntil = NEVER;
  body.stunUntil = NEVER;
}

export function isKnocked(body: PlayerBody, now: number): boolean {
  return now < body.knockedUntil + GETUP_SECONDS;
}

/** Knocks a body away from a point and disables steering for a while. */
export function knockDown(body: PlayerBody, now: number, fromX: number, fromZ: number): void {
  let dx = body.x - fromX;
  let dz = body.z - fromZ;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) {
    dx = Math.sin(body.faceY) * -1;
    dz = Math.cos(body.faceY) * -1;
  } else {
    dx /= len;
    dz /= len;
  }
  body.vx = dx * KNOCKDOWN_IMPULSE;
  body.vz = dz * KNOCKDOWN_IMPULSE;
  body.vy = KNOCKDOWN_POP;
  body.grounded = false;
  body.knockedUntil = now + KNOCKDOWN_SECONDS;
}

export function deriveAnim(body: PlayerBody, now: number): PlayerAnimState {
  if (now < body.knockedUntil) return 'knocked';
  if (now < body.knockedUntil + GETUP_SECONDS) return 'getup';
  if (now < body.pushAnimUntil) return 'push';
  if (!body.grounded) return body.vy > 0.5 ? 'jump' : 'fall';
  return Math.hypot(body.vx, body.vz) > 0.6 ? 'run' : 'idle';
}

/** Closest point on the 2D segment (x1,z1)-(x2,z2) to (px,pz). */
function closestOnSegment(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): { x: number; z: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq < 1e-9 ? 0 : Math.min(1, Math.max(0, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return { x: x1 + dx * t, z: z1 + dz * t };
}

/** The point a hazard pushes a body away from (used for knockdown direction). */
export function hazardPushOrigin(hazard: HazardShape, body: PlayerBody): { x: number; z: number } {
  switch (hazard.kind) {
    case 'sphere':
      return { x: hazard.x, z: hazard.z };
    case 'cylinder':
      return { x: hazard.x, z: hazard.z };
    case 'segment':
      return closestOnSegment(body.x, body.z, hazard.x1, hazard.z1, hazard.x2, hazard.z2);
    default:
      return { x: (hazard.minX + hazard.maxX) / 2, z: (hazard.minZ + hazard.maxZ) / 2 };
  }
}

export function hazardHitsBody(hazard: HazardShape, body: PlayerBody): boolean {
  const top = body.y + PLAYER_HEIGHT;
  if (hazard.kind === 'segment') {
    const nearest = closestOnSegment(body.x, body.z, hazard.x1, hazard.z1, hazard.x2, hazard.z2);
    const horizontal = Math.hypot(body.x - nearest.x, body.z - nearest.z);
    return (
      horizontal < hazard.radius + PLAYER_RADIUS &&
      hazard.y + hazard.radius > body.y &&
      hazard.y - hazard.radius < top
    );
  }
  if (hazard.kind === 'cylinder') {
    return (
      Math.hypot(body.x - hazard.x, body.z - hazard.z) < hazard.radius + PLAYER_RADIUS &&
      top > hazard.minY &&
      body.y < hazard.maxY
    );
  }
  if (hazard.kind === 'sphere') {
    // Closest point on the body's vertical segment (y..top) to the sphere centre.
    const cy = Math.min(Math.max(hazard.y, body.y), top);
    const dist = Math.hypot(hazard.x - body.x, hazard.y - cy, hazard.z - body.z);
    return dist < hazard.radius + PLAYER_RADIUS;
  }
  return (
    body.x + PLAYER_RADIUS > hazard.minX &&
    body.x - PLAYER_RADIUS < hazard.maxX &&
    body.z + PLAYER_RADIUS > hazard.minZ &&
    body.z - PLAYER_RADIUS < hazard.maxZ &&
    top > hazard.minY &&
    body.y < hazard.maxY
  );
}
