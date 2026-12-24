import { NEVER, type PlayerBody } from '../physics/body';
import type { Collider } from '../physics/colliders';
import type { BodyCollision, MovementModel } from '../physics/movement';
import type { MoveInput } from '../physics/step';
import type { PlayerAnimState, RacerSnapshot } from '../types';
import { BUMP, SLEIGH } from './constants';
import { createSleighBody, isBoosting, isSpinning, type SleighBody } from './sleighBody';
import { projectOnTrack, type BuiltTrack } from './track';

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  return Math.max(value - maxDelta, target);
}

/** Vehicles read steering and throttle as independent axes (no unit-disc clamp). */
function sanitizeAxes(input: MoveInput): MoveInput {
  const clamp = (v: number): number => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  return { moveX: clamp(input.moveX), moveZ: clamp(input.moveZ), jump: Boolean(input.jump) };
}

function steerFactor(speed: number): number {
  return Math.min(1, Math.abs(speed) / SLEIGH.minSteerSpeed);
}

/** Starts a boost; also gives an immediate speed kick so it feels punchy. */
export function applyBoost(body: SleighBody, now: number, seconds: number, power: number): void {
  body.boostUntil = Math.max(body.boostUntil, now + seconds);
  body.boostPower = Math.max(isBoosting(body, now) ? body.boostPower : 1, power);
  body.speed = Math.max(body.speed, SLEIGH.topSpeed * 0.9);
}

/** Spins the sleigh out: no steering for a while, then a short grace period. */
export function spinOut(body: SleighBody, now: number): void {
  body.spinUntil = now + SLEIGH.spinSeconds;
  body.invincibleUntil = body.spinUntil + SLEIGH.spinInvincibleSeconds;
  body.speed *= 0.25;
  body.driftDir = 0;
  body.driftCharge = 0;
  body.driftHeld = false;
  body.steer = 0;
  body.boostUntil = NEVER;
}

/** Ratio of the current top speed that is available (offroad, boost, bell). */
export function currentTopSpeed(body: SleighBody, now: number): number {
  let top: number = SLEIGH.topSpeed;
  if (body.offroad) top *= SLEIGH.offroadFactor;
  if (now < body.bellUntil) top *= SLEIGH.bellSpeedMul;
  if (isBoosting(body, now)) top = Math.max(top, SLEIGH.topSpeed * body.boostPower);
  return top;
}

function resolveObstacles(body: SleighBody, world: readonly Collider[]): void {
  for (const c of world) {
    if (!c.active || c.kind !== 'cylinder') continue;
    const dx = body.x - c.x;
    const dz = body.z - c.z;
    const dist = Math.hypot(dx, dz);
    const min = c.radius + SLEIGH.radius;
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
    body.speed *= SLEIGH.bumpSpeedKeep;
    body.bumped = true;
  }
}

function clampToSnowbank(body: SleighBody, track: BuiltTrack): void {
  const limit = track.shape.width / 2 + track.shape.shoulder;
  const proj = projectOnTrack(track, body.x, body.z, body.trackIndex);
  body.trackIndex = proj.index;
  body.offroad = Math.abs(proj.lateral) > track.shape.width / 2;
  if (Math.abs(proj.lateral) <= limit) return;
  const over = Math.abs(proj.lateral) - limit;
  const sign = Math.sign(proj.lateral);
  // right normal = (-tz, tx)
  const nx = -track.tz[proj.index] * sign;
  const nz = track.tx[proj.index] * sign;
  body.x -= nx * over;
  body.z -= nz * over;
  const into = body.vx * nx + body.vz * nz;
  if (into > 0) {
    body.vx -= 1.6 * into * nx;
    body.vz -= 1.6 * into * nz;
  }
  body.speed *= SLEIGH.bumpSpeedKeep;
  body.bumped = true;
}

/**
 * One fixed step of the Mario-Kart-style arcade sleigh. Input: steer = moveX, brake = moveZ > 0,
 * `jump` = drift held. The sleigh auto-accelerates up to top speed with no gas key required.
 * Steering is eased (smooth turns on a keyboard). Drifting locks in while Drift is held and
 * steering crosses the threshold (buffering Space-before-steer), holds while Drift stays held,
 * and scales smoothly between wide counter-steer and tight turn-in arcs.
 * Pure + deterministic: used by the server for every racer and by the client to predict the local one.
 */
export function stepSleigh(
  body: SleighBody,
  rawInput: MoveInput,
  world: readonly Collider[],
  track: BuiltTrack,
  dt: number,
  now: number
): void {
  const input = sanitizeAxes(rawInput);
  const throttle = -input.moveZ;
  const braking = throttle < -0.05;
  const spinning = isSpinning(body, now);
  body.bumped = false;

  // Eased steering: quick to engage, a bit quicker to return to centre.
  const wanted = spinning ? 0 : input.moveX;
  const turningIn = Math.abs(wanted) > 0.01 && (body.steer === 0 || Math.sign(wanted) === Math.sign(body.steer));
  body.steer = approach(body.steer, wanted, (turningIn ? SLEIGH.steerRiseRate : SLEIGH.steerReturnRate) * dt);
  const steer = body.steer;

  const top = currentTopSpeed(body, now);
  // Drift: auto-accelerates so no gas key is needed; holding Drift buffers until steering crosses the threshold.
  const startSpeed = SLEIGH.topSpeed * SLEIGH.driftMinSpeedFactor;
  const holdSpeed = SLEIGH.topSpeed * SLEIGH.driftHoldSpeedFactor;
  if (body.driftDir === 0) {
    if (input.jump && !spinning && body.speed > startSpeed && Math.abs(input.moveX) > SLEIGH.driftSteerStartThreshold) {
      body.driftDir = Math.sign(input.moveX);
      body.driftCharge = 0;
    }
  } else if (!input.jump || spinning || body.speed < holdSpeed) {
    if (!input.jump && body.driftCharge >= SLEIGH.driftChargeSeconds && !spinning) {
      applyBoost(body, now, SLEIGH.driftBoostSeconds, SLEIGH.driftBoostPower);
      body.driftBoostAt = now;
    }
    body.driftDir = 0;
    body.driftCharge = 0;
  } else {
    const bias = steer * body.driftDir;
    const chargeRate = Math.max(SLEIGH.driftChargeMinRate, 1 + SLEIGH.driftChargeTightBonus * bias);
    body.driftCharge += dt * chargeRate;
  }
  body.driftHeld = input.jump;

  const drifting = body.driftDir !== 0;
  if (spinning) {
    body.speed = approach(body.speed, 0, SLEIGH.brake * dt);
  } else {
    let target: number = top;
    let rate: number = SLEIGH.accel * (isBoosting(body, now) ? SLEIGH.boostAccelMul : 1);
    if (braking) {
      if (drifting) {
        // Feathering the brake in a drift: scrub a little speed, keep it controlled.
        target = top * SLEIGH.driftBrakeSpeedFactor;
        rate = SLEIGH.brake * SLEIGH.driftBrakeDecelMul;
      } else {
        target = body.speed > 0.5 ? 0 : -SLEIGH.reverseSpeed;
        rate = SLEIGH.brake;
      }
    }
    // Going faster than top speed (after boost) bleeds off smoothly.
    if (body.speed > top) rate = Math.max(rate, SLEIGH.coastDecel * 2);
    body.speed = approach(body.speed, target, rate * dt);

    const driftBias = steer * body.driftDir;
    const brakeTighten = drifting && braking ? SLEIGH.driftBrakeTighten : 0;
    const driftTurn = drifting
      ? body.driftDir * (SLEIGH.driftTurnBase + SLEIGH.driftTurnSteer * driftBias + brakeTighten) * SLEIGH.driftTurnMul
      : steer;
    const direction = body.speed < -0.1 ? -1 : 1;
    const speedLoss = 1 - SLEIGH.highSpeedTurnLoss * Math.min(1, Math.abs(body.speed) / SLEIGH.topSpeed);
    body.faceY -= driftTurn * SLEIGH.turnRate * steerFactor(body.speed) * speedLoss * direction * dt;
  }

  const grip = drifting ? SLEIGH.driftGrip : SLEIGH.grip;
  const k = Math.min(1, grip * dt);
  // While drifting the sleigh keeps sliding a little outside the heading.
  const slide = drifting ? body.driftDir * SLEIGH.driftSlideAngle : 0;
  const moveAngle = body.faceY + slide;
  body.vx += (Math.sin(moveAngle) * body.speed - body.vx) * k;
  body.vz += (Math.cos(moveAngle) * body.speed - body.vz) * k;
  body.x += (body.vx + body.kickX) * dt;
  body.z += (body.vz + body.kickZ) * dt;
  const decay = Math.exp(-BUMP.kickDecay * dt);
  body.kickX *= decay;
  body.kickZ *= decay;
  body.y = 0;
  body.vy = 0;
  body.grounded = true;

  resolveObstacles(body, world);
  clampToSnowbank(body, track);
}

function massOf(body: SleighBody, now: number): number {
  return now < body.bellUntil ? BUMP.bellMass : 1;
}

/**
 * Sleigh-vs-sleigh bounce: equal-mass elastic-ish collision (the Golden Bell is heavier), with a
 * lingering sideways kick so the bounce reads clearly. Returns notable bumps for events/FX.
 */
export function collideSleighs(bodies: readonly SleighBody[], now: number): BodyCollision[] {
  const hits: BodyCollision[] = [];
  const minDist = SLEIGH.radius * 2;
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= minDist) continue;
      const nx = dist < 1e-4 ? 1 : dx / dist;
      const nz = dist < 1e-4 ? 0 : dz / dist;
      const ma = massOf(a, now);
      const mb = massOf(b, now);
      const total = ma + mb;
      const overlap = minDist - dist;
      a.x -= nx * overlap * (mb / total);
      a.z -= nz * overlap * (mb / total);
      b.x += nx * overlap * (ma / total);
      b.z += nz * overlap * (ma / total);

      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing <= 0) continue;
      const impulse = ((1 + BUMP.restitution) * closing) / (1 / ma + 1 / mb);
      applyBump(a, -nx, -nz, impulse / ma);
      applyBump(b, nx, nz, impulse / mb);
      if (closing >= BUMP.minImpact && now - a.bumpEventAt > BUMP.eventCooldown && now - b.bumpEventAt > BUMP.eventCooldown) {
        a.bumpEventAt = now;
        b.bumpEventAt = now;
        hits.push({ a: i, b: j, strength: closing });
      }
    }
  }
  return hits;
}

function applyBump(body: SleighBody, nx: number, nz: number, dv: number): void {
  const oldSpeed = body.speed;
  body.vx += nx * dv;
  body.vz += nz * dv;
  const kick = dv * BUMP.kickFactor;
  body.kickX += nx * kick;
  body.kickZ += nz * kick;
  const kickLen = Math.hypot(body.kickX, body.kickZ);
  if (kickLen > BUMP.maxKick) {
    body.kickX *= BUMP.maxKick / kickLen;
    body.kickZ *= BUMP.maxKick / kickLen;
  }
  // Keep forward speed in step with what the impulse did along the heading (never fully stopped).
  const along = body.vx * Math.sin(body.faceY) + body.vz * Math.cos(body.faceY);
  body.speed = oldSpeed > 0 ? Math.max(along, oldSpeed * 0.35) : along;
}

export function deriveSleighAnim(body: PlayerBody, now: number): PlayerAnimState {
  const sleigh = body as SleighBody;
  if (isSpinning(sleigh, now)) return 'knocked';
  return Math.hypot(body.vx, body.vz) > 1 ? 'run' : 'idle';
}

export function hydrateSleighBody(body: SleighBody, snap: RacerSnapshot, now: number): void {
  body.speed = snap.speed;
  body.driftDir = snap.driftDir;
  body.driftCharge = snap.driftCharge;
  body.boostUntil = snap.boostLeft > 0 ? now + snap.boostLeft : NEVER;
  body.boostPower = snap.boostPower || 1;
  body.bellUntil = snap.bellLeft > 0 ? now + snap.bellLeft : NEVER;
  body.spinUntil = snap.spinLeft > 0 ? now + snap.spinLeft : NEVER;
  body.invincibleUntil = snap.invincibleLeft > 0 ? now + snap.invincibleLeft : NEVER;
  body.steer = snap.steer;
  body.kickX = snap.kickX;
  body.kickZ = snap.kickZ;
}

/** The movement model for one built track (server and client share it). */
export function createSleighMovement(track: BuiltTrack): MovementModel<SleighBody> {
  return {
    id: 'sleigh',
    createBody: createSleighBody,
    step: (body, input, world, dt, now) => stepSleigh(body, input, world, track, dt, now),
    deriveAnim: deriveSleighAnim,
    separationRadius: SLEIGH.radius,
    collide: collideSleighs,
    allowsPush: false,
    hydrate: hydrateSleighBody,
  };
}
