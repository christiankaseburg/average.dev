import type { Collider } from './colliders';
import {
  AIR_ACCEL,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  JUMP_VELOCITY,
  KNOCKED_FRICTION,
  MAX_FALL_SPEED,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  RUN_SPEED,
  STEP_HEIGHT,
} from './constants';
import { isKnocked, type PlayerBody } from './body';

export interface MoveInput {
  moveX: number;
  moveZ: number;
  jump: boolean;
}

export const NO_INPUT: Readonly<MoveInput> = { moveX: 0, moveZ: 0, jump: false };

const EPS = 1e-3;

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  return Math.max(value - maxDelta, target);
}

/** Clamps movement to a unit disc and rejects NaN/Infinity. */
export function sanitizeInput(input: MoveInput): MoveInput {
  let mx = Number.isFinite(input.moveX) ? input.moveX : 0;
  let mz = Number.isFinite(input.moveZ) ? input.moveZ : 0;
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  return { moveX: mx, moveZ: mz, jump: Boolean(input.jump) };
}

function overlapsXZ(
  body: PlayerBody,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): boolean {
  return (
    body.x + PLAYER_RADIUS > minX &&
    body.x - PLAYER_RADIUS < maxX &&
    body.z + PLAYER_RADIUS > minZ &&
    body.z - PLAYER_RADIUS < maxZ
  );
}

function integrate(body: PlayerBody, world: readonly Collider[], dt: number): void {
  // Vertical pass: land on or bonk against boxes.
  const prevY = body.y;
  body.y += body.vy * dt;
  body.grounded = false;
  for (const c of world) {
    if (!c.active || c.kind !== 'box') continue;
    if (!overlapsXZ(body, c.minX, c.maxX, c.minZ, c.maxZ)) continue;
    if (body.vy <= 0 && prevY >= c.maxY - EPS && body.y <= c.maxY) {
      body.y = c.maxY;
      body.vy = 0;
      body.grounded = true;
    } else if (body.vy > 0 && prevY + PLAYER_HEIGHT <= c.minY + EPS && body.y + PLAYER_HEIGHT > c.minY) {
      body.y = c.minY - PLAYER_HEIGHT;
      body.vy = 0;
    }
  }

  // Horizontal pass.
  body.x += body.vx * dt;
  body.z += body.vz * dt;
  for (const c of world) {
    if (!c.active) continue;
    if (c.kind === 'box') {
      if (!(body.y + STEP_HEIGHT < c.maxY && body.y + PLAYER_HEIGHT > c.minY)) continue;
      if (!overlapsXZ(body, c.minX, c.maxX, c.minZ, c.maxZ)) continue;
      const pushLeft = body.x + PLAYER_RADIUS - c.minX;
      const pushRight = c.maxX - (body.x - PLAYER_RADIUS);
      const pushBack = body.z + PLAYER_RADIUS - c.minZ;
      const pushFront = c.maxZ - (body.z - PLAYER_RADIUS);
      const min = Math.min(pushLeft, pushRight, pushBack, pushFront);
      if (min === pushLeft) {
        body.x -= pushLeft;
        body.vx = Math.min(body.vx, 0);
      } else if (min === pushRight) {
        body.x += pushRight;
        body.vx = Math.max(body.vx, 0);
      } else if (min === pushBack) {
        body.z -= pushBack;
        body.vz = Math.min(body.vz, 0);
      } else {
        body.z += pushFront;
        body.vz = Math.max(body.vz, 0);
      }
    } else {
      if (!(body.y + STEP_HEIGHT < c.maxY && body.y + PLAYER_HEIGHT > c.minY)) continue;
      const dx = body.x - c.x;
      const dz = body.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = c.radius + PLAYER_RADIUS;
      if (dist >= minDist) continue;
      const nx = dist < 1e-4 ? 1 : dx / dist;
      const nz = dist < 1e-4 ? 0 : dz / dist;
      body.x = c.x + nx * minDist;
      body.z = c.z + nz * minDist;
      const into = body.vx * nx + body.vz * nz;
      if (into < 0) {
        // Bumpers bounce players back a little: fun and forgiving.
        body.vx -= 1.6 * into * nx;
        body.vz -= 1.6 * into * nz;
      }
    }
  }
}

/**
 * Advances one player body by `dt`. Pure and deterministic: used by the server for every player
 * and by the client to predict the local player.
 */
export function stepPlayer(
  body: PlayerBody,
  rawInput: MoveInput,
  world: readonly Collider[],
  dt: number,
  now: number
): void {
  const input = sanitizeInput(rawInput);
  const knocked = isKnocked(body, now);
  const stunned = now < body.stunUntil;

  if (!knocked && !stunned) {
    const accel = body.grounded ? GROUND_ACCEL : AIR_ACCEL;
    body.vx = approach(body.vx, input.moveX * RUN_SPEED, accel * dt);
    body.vz = approach(body.vz, input.moveZ * RUN_SPEED, accel * dt);
    if (input.jump && body.grounded) {
      body.vy = JUMP_VELOCITY;
      body.grounded = false;
    }
    if (Math.hypot(input.moveX, input.moveZ) > 0.1) {
      body.faceY = Math.atan2(input.moveX, input.moveZ);
    }
  } else if (body.grounded) {
    const friction = knocked ? KNOCKED_FRICTION : GROUND_FRICTION;
    body.vx = approach(body.vx, 0, friction * dt);
    body.vz = approach(body.vz, 0, friction * dt);
  }

  body.vy = Math.max(body.vy - GRAVITY * dt, -MAX_FALL_SPEED);
  integrate(body, world, dt);
}
