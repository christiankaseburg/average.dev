import { NEVER, type PlayerBody } from '../physics/body';
import type { Collider } from '../physics/colliders';
import type { BodyCollision, MovementModel } from '../physics/movement';
import type { MoveInput } from '../physics/step';
import type { PlayerAnimState } from '../types';
import { BUMP, DOWNHILL, SLEIGH } from './constants';
import {
  surfaceHeightAt,
  type BuiltDownhillTrack,
  type DownhillRampShape,
} from './downhillTrack';
import { createSleighBody, isBoosting, isSpinning, type SleighBody } from './sleighBody';
import { applyBoost, collideSleighs, hydrateSleighBody } from './stepSleigh';
import { angleDiff } from './track';

/** Sled body for Downhill Sleigh: reuses SleighBody plus ramp/airtime state. */
export interface DownhillBody extends SleighBody {
  /** Timestamp when a ramp launch boost last fired (server emits an event). */
  rampBoostAt: number;
  wasOnRamp: boolean;
  lastRampS: number;
  lastRampLaunchVy: number;
  lastRampBoostPower: number;
  /** True while holding forward/Tuck (not spinning out). */
  tucking: boolean;
}

export function createDownhillBody(x = 0, y = 0, z = 0, faceY = 0): DownhillBody {
  return {
    ...createSleighBody(x, y, z, faceY),
    rampBoostAt: NEVER,
    wasOnRamp: false,
    lastRampS: 0,
    lastRampLaunchVy: 0,
    lastRampBoostPower: 1,
    tucking: false,
  };
}

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  return Math.max(value - maxDelta, target);
}

function sanitizeAxes(input: MoveInput): MoveInput {
  const clamp = (v: number): number => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  return { moveX: clamp(input.moveX), moveZ: clamp(input.moveZ), jump: Boolean(input.jump) };
}

function currentDownhillTargetSpeed(body: DownhillBody, throttle: number, now: number): { target: number; rate: number } {
  let base: number = DOWNHILL.baseSpeed;
  let rate: number = DOWNHILL.accel;
  if (throttle > 0.05) {
    base = DOWNHILL.baseSpeed + (DOWNHILL.tuckSpeed - DOWNHILL.baseSpeed) * throttle;
    rate = DOWNHILL.tuckAccel;
  } else if (throttle < -0.05) {
    base = DOWNHILL.baseSpeed + (DOWNHILL.baseSpeed - DOWNHILL.brakeSpeed) * throttle;
    rate = DOWNHILL.brakeDecel;
  }
  if (body.offroad) base *= DOWNHILL.offroadFactor;
  if (now < body.bellUntil) base *= SLEIGH.bellSpeedMul;
  if (isBoosting(body, now)) {
    base = Math.max(base, DOWNHILL.baseSpeed * body.boostPower);
    rate *= SLEIGH.boostAccelMul;
  }
  return { target: base, rate };
}

function resolveDownhillObstacles(body: DownhillBody, world: readonly Collider[]): void {
  for (const c of world) {
    if (!c.active || c.kind !== 'cylinder') continue;
    // Allow clearing low obstacles when jumping above them.
    if (body.y >= c.maxY - 0.1 || body.y + 1.2 < c.minY) continue;
    const dx = body.x - c.x;
    const dz = body.z - c.z;
    const dist = Math.hypot(dx, dz);
    const min = c.radius + DOWNHILL.radius;
    if (dist >= min) continue;
    const nx = dist < 1e-4 ? 1 : dx / dist;
    const nz = dist < 1e-4 ? 0 : dz / dist;
    body.x = c.x + nx * min;
    body.z = c.z + nz * min;
    const into = body.vx * nx + body.vz * nz;
    if (into < 0) {
      body.vx -= 1.5 * into * nx;
      body.vz -= 1.5 * into * nz;
    }
    body.speed *= DOWNHILL.bumpSpeedKeep;
    body.bumped = true;
  }
}

function clampToDownhillBounds(body: DownhillBody, track: BuiltDownhillTrack): void {
  const limit = track.shape.width / 2 + track.shape.shoulder;
  const proj = surfaceHeightAt(track, [], body.x, body.z, body.trackIndex).proj;
  body.trackIndex = proj.index;
  body.offroad = Math.abs(proj.lateral) > track.shape.width / 2;

  if (Math.abs(proj.lateral) > limit) {
    const over = Math.abs(proj.lateral) - limit;
    const sign = Math.sign(proj.lateral);
    const nx = -track.tz[proj.index] * sign;
    const nz = track.tx[proj.index] * sign;
    body.x -= nx * over;
    body.z -= nz * over;
    const into = body.vx * nx + body.vz * nz;
    if (into > 0) {
      body.vx -= 1.5 * into * nx;
      body.vz -= 1.5 * into * nz;
    }
    body.speed *= DOWNHILL.bumpSpeedKeep;
    body.bumped = true;
  }

  // Clamp start/end along the open track.
  const minS = 2;
  const maxS = track.length - 1;
  if (proj.s < minS || proj.s > maxS) {
    const push = proj.s < minS ? minS - proj.s : maxS - proj.s;
    body.x += track.tx[proj.index] * push;
    body.z += track.tz[proj.index] * push;
  }
}

/**
 * One fixed step of the auto-downhill sled: gravity keeps the sled moving down the mountain,
 * holding forward tucks for extra speed, back brakes, steering carves left/right, and Space
 * bunny-hops (or boosts off ramp lips). Pure + deterministic for server & client prediction.
 */
export function stepDownhillSleigh(
  body: DownhillBody,
  rawInput: MoveInput,
  world: readonly Collider[],
  track: BuiltDownhillTrack,
  ramps: readonly DownhillRampShape[],
  dt: number,
  now: number
): void {
  const input = sanitizeAxes(rawInput);
  const throttle = -input.moveZ;
  const spinning = isSpinning(body, now);
  body.bumped = false;

  // Eased steering (reduced while airborne for crisp carving feel).
  const wanted = spinning ? 0 : input.moveX;
  const turningIn =
    Math.abs(wanted) > 0.01 && (body.steer === 0 || Math.sign(wanted) === Math.sign(body.steer));
  body.steer = approach(
    body.steer,
    wanted,
    (turningIn ? DOWNHILL.steerRiseRate : DOWNHILL.steerReturnRate) * dt
  );

  if (spinning) {
    body.tucking = false;
    body.speed = approach(body.speed, 0, DOWNHILL.brakeDecel * dt);
  } else {
    body.tucking = throttle > 0.05;
    const { target, rate } = currentDownhillTargetSpeed(body, throttle, now);
    const effectiveRate = body.speed > target ? Math.max(rate, DOWNHILL.coastDecel * 2) : rate;
    body.speed = approach(body.speed, target, effectiveRate * dt);

    const speedFactor = Math.min(1, Math.abs(body.speed) / DOWNHILL.minSteerSpeed);
    const speedLoss = 1 - DOWNHILL.highSpeedTurnLoss * Math.min(1, Math.abs(body.speed) / DOWNHILL.tuckSpeed);
    const airMul = body.grounded ? 1 : DOWNHILL.airSteerFactor;
    const tuckMul = body.tucking ? DOWNHILL.tuckTurnMul : 1;
    body.faceY -= body.steer * DOWNHILL.turnRate * speedFactor * speedLoss * airMul * tuckMul * dt;
  }

  // Keep heading roughly downhill so players cannot accidentally turn back uphill.
  const preSurface = surfaceHeightAt(track, ramps, body.x, body.z, body.trackIndex);
  const trackHeading = Math.atan2(track.tx[preSurface.proj.index], track.tz[preSurface.proj.index]);
  const relAngle = angleDiff(trackHeading, body.faceY);
  if (Math.abs(relAngle) > DOWNHILL.maxHeadingAngleFromTrack) {
    body.faceY = trackHeading + Math.sign(relAngle) * DOWNHILL.maxHeadingAngleFromTrack;
  }

  const grip = body.grounded ? DOWNHILL.grip : DOWNHILL.grip * 0.4;
  const k = Math.min(1, grip * dt);
  body.vx += (Math.sin(body.faceY) * body.speed - body.vx) * k;
  body.vz += (Math.cos(body.faceY) * body.speed - body.vz) * k;
  body.x += (body.vx + body.kickX) * dt;
  body.z += (body.vz + body.kickZ) * dt;
  const decay = Math.exp(-BUMP.kickDecay * dt);
  body.kickX *= decay;
  body.kickZ *= decay;

  resolveDownhillObstacles(body, world);
  clampToDownhillBounds(body, track);

  const surface = surfaceHeightAt(track, ramps, body.x, body.z, body.trackIndex);
  body.trackIndex = surface.proj.index;

  const exitedRampLip =
    body.wasOnRamp &&
    !surface.onRamp &&
    surface.proj.s >= body.lastRampS - 1.5 &&
    body.speed > 4 &&
    body.grounded;

  if (exitedRampLip) {
    const bonus = input.jump ? DOWNHILL.rampJumpBonusVy : 0;
    body.vy = body.lastRampLaunchVy + bonus;
    body.grounded = false;
    applyBoost(body, now, DOWNHILL.rampBoostSeconds, body.lastRampBoostPower);
    body.rampBoostAt = now;
  } else if (body.grounded && input.jump && !spinning) {
    body.vy = DOWNHILL.hopVy;
    body.grounded = false;
  }

  if (body.grounded) {
    body.y = surface.groundY;
    body.vy = 0;
  } else if (!exitedRampLip) {
    body.vy -= DOWNHILL.gravity * dt;
    body.y += body.vy * dt;
    if (body.y <= surface.groundY && body.vy <= 0) {
      body.y = surface.groundY;
      body.vy = 0;
      body.grounded = true;
    }
  }

  body.wasOnRamp = surface.onRamp && body.grounded;
  if (surface.ramp) {
    body.lastRampS = surface.ramp.s;
    body.lastRampLaunchVy = surface.ramp.launchVy;
    body.lastRampBoostPower = surface.ramp.boostPower;
  }
}

/** 3D sled-vs-sled collision: reuses `collideSleighs` while ignoring pairs separated vertically in mid-air. */
export function collideDownhillSleighs(bodies: readonly DownhillBody[], now: number): BodyCollision[] {
  const hits: BodyCollision[] = [];
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      if (Math.abs(bodies[i].y - bodies[j].y) > 1.6) continue;
      const pairHits = collideSleighs([bodies[i], bodies[j]], now);
      for (const h of pairHits) hits.push({ a: i, b: j, strength: h.strength });
    }
  }
  return hits;
}

export function deriveDownhillAnim(body: PlayerBody, now: number): PlayerAnimState {
  const sled = body as DownhillBody;
  if (isSpinning(sled, now)) return 'knocked';
  if (!body.grounded) return body.vy >= 0 ? 'jump' : 'fall';
  return Math.hypot(body.vx, body.vz) > 1 ? 'run' : 'idle';
}

export function createDownhillMovement(
  track: BuiltDownhillTrack,
  ramps: readonly DownhillRampShape[]
): MovementModel<DownhillBody> {
  return {
    id: 'downhill_sleigh',
    createBody: createDownhillBody,
    step: (body, input, world, dt, now) => stepDownhillSleigh(body, input, world, track, ramps, dt, now),
    deriveAnim: deriveDownhillAnim,
    separationRadius: DOWNHILL.radius,
    collide: collideDownhillSleighs,
    allowsPush: false,
    hydrate: hydrateSleighBody,
  };
}
