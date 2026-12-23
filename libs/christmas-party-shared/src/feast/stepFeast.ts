import { createBody, deriveAnim, isKnocked, NEVER, type PlayerBody } from '../physics/body';
import type { Collider } from '../physics/colliders';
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
} from '../physics/constants';
import type { MovementModel } from '../physics/movement';
import { sanitizeInput, type MoveInput } from '../physics/step';
import type { FeastPlayerSnapshot } from '../types';
import { FEAST_CONFIG } from './constants';
import {
  feastCollisionRadius,
  feastDashCooldown,
  feastScaleForScore,
  feastSpeedMultiplier,
} from './progression';

const EPS = 1e-3;

export interface FeastBody extends PlayerBody {
  feastScore: number;
  dashUntil: number;
  dashCooldownUntil: number;
  dashDirX: number;
  dashDirZ: number;
  buffUntil: number;
}

export function createFeastBody(x = 0, y = 0, z = 0, faceY = 0): FeastBody {
  return {
    ...createBody(x, y, z, faceY),
    feastScore: 0,
    dashUntil: NEVER,
    dashCooldownUntil: NEVER,
    dashDirX: 0,
    dashDirZ: 1,
    buffUntil: NEVER,
  };
}

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  return Math.max(value - maxDelta, target);
}

/** Triggers a Sugar Dash burst along the input direction (or facing direction when idle). */
export function triggerFeastDash(
  body: FeastBody,
  now: number,
  moveX = 0,
  moveZ = 0,
): boolean {
  if (now < body.dashCooldownUntil || isKnocked(body, now) || now < body.stunUntil) {
    return false;
  }
  const len = Math.hypot(moveX, moveZ);
  const dx = len > 0.1 ? moveX / len : Math.sin(body.faceY);
  const dz = len > 0.1 ? moveZ / len : Math.cos(body.faceY);
  body.dashDirX = dx;
  body.dashDirZ = dz;
  body.dashUntil = now + FEAST_CONFIG.dashDuration;
  body.dashCooldownUntil = now + feastDashCooldown(body.feastScore);
  body.vx = dx * FEAST_CONFIG.dashSpeed;
  body.vz = dz * FEAST_CONFIG.dashSpeed;
  body.faceY = Math.atan2(dx, dz);
  return true;
}

function overlapsXZ(
  body: FeastBody,
  radius: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  return (
    body.x + radius > minX &&
    body.x - radius < maxX &&
    body.z + radius > minZ &&
    body.z - radius < maxZ
  );
}

function resolveBoxHorizontal(
  body: FeastBody,
  radius: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): void {
  const pushLeft = body.x + radius - minX;
  const pushRight = maxX - (body.x - radius);
  const pushBack = body.z + radius - minZ;
  const pushFront = maxZ - (body.z - radius);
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
}

function integrateFeast(body: FeastBody, world: readonly Collider[], dt: number): void {
  const radius = feastCollisionRadius(body.feastScore);
  const height = PLAYER_HEIGHT * feastScaleForScore(body.feastScore);
  const prevY = body.y;
  body.y += body.vy * dt;
  body.grounded = false;

  for (const c of world) {
    if (!c.active || c.kind !== 'box') continue;
    if (!overlapsXZ(body, radius, c.minX, c.maxX, c.minZ, c.maxZ)) continue;
    if (body.vy <= 0 && prevY >= c.maxY - EPS && body.y <= c.maxY) {
      body.y = c.maxY;
      body.vy = 0;
      body.grounded = true;
    } else if (body.vy > 0 && prevY + height <= c.minY + EPS && body.y + height > c.minY) {
      body.y = c.minY - height;
      body.vy = 0;
    }
  }

  body.x += body.vx * dt;
  body.z += body.vz * dt;
  for (const c of world) {
    if (!c.active) continue;
    if (c.kind === 'box') {
      if (!(body.y + STEP_HEIGHT < c.maxY && body.y + height > c.minY)) continue;
      if (!overlapsXZ(body, radius, c.minX, c.maxX, c.minZ, c.maxZ)) continue;
      resolveBoxHorizontal(body, radius, c.minX, c.maxX, c.minZ, c.maxZ);
    } else {
      if (!(body.y + STEP_HEIGHT < c.maxY && body.y + height > c.minY)) continue;
      const dx = body.x - c.x;
      const dz = body.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = c.radius + radius;
      if (dist >= minDist) continue;
      const nx = dist < 1e-4 ? 1 : dx / dist;
      const nz = dist < 1e-4 ? 0 : dz / dist;
      body.x = c.x + nx * minDist;
      body.z = c.z + nz * minDist;
      const into = body.vx * nx + body.vz * nz;
      if (into < 0) {
        body.vx -= into * nx;
        body.vz -= into * nz;
      }
    }
  }
}

/** Deterministic Feast Square movement step (used by both server and client prediction). */
export function stepFeastPlayer(
  body: FeastBody,
  rawInput: MoveInput,
  world: readonly Collider[],
  dt: number,
  now: number,
): void {
  const input = sanitizeInput(rawInput);
  const knocked = isKnocked(body, now);
  const stunned = now < body.stunUntil;
  const dashing = now < body.dashUntil;

  if (dashing && !knocked && !stunned) {
    body.vx = body.dashDirX * FEAST_CONFIG.dashSpeed;
    body.vz = body.dashDirZ * FEAST_CONFIG.dashSpeed;
    body.faceY = Math.atan2(body.dashDirX, body.dashDirZ);
  } else if (!knocked && !stunned) {
    const accel = body.grounded ? GROUND_ACCEL : AIR_ACCEL;
    const speed = RUN_SPEED * feastSpeedMultiplier(body.feastScore, now < body.buffUntil);
    body.vx = approach(body.vx, input.moveX * speed, accel * dt);
    body.vz = approach(body.vz, input.moveZ * speed, accel * dt);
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
  integrateFeast(body, world, dt);
}

export function hydrateFeastBody(body: FeastBody, snapshot: FeastPlayerSnapshot, now: number): void {
  body.feastScore = snapshot.score;
  body.dashUntil = snapshot.dashLeft > 0 ? now + snapshot.dashLeft : NEVER;
  body.dashCooldownUntil = snapshot.dashCooldownLeft > 0 ? now + snapshot.dashCooldownLeft : NEVER;
  body.buffUntil = snapshot.buffLeft > 0 ? now + snapshot.buffLeft : NEVER;
}

export const FEAST_MOVEMENT: MovementModel<FeastBody> = {
  id: 'feast',
  createBody: createFeastBody,
  step: stepFeastPlayer,
  deriveAnim,
  separationRadius: PLAYER_RADIUS,
  allowsPush: false,
  hydrateFeast: hydrateFeastBody,
};
