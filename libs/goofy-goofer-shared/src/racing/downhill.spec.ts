import { describe, expect, it } from 'vitest';
import {
  SNOWY_PEAK,
  createDownhillColliders,
  downhillBoostPads,
  downhillGridSpawns,
  downhillItemBoxes,
  downhillMovingHazardPos,
} from '../layouts/downhillSlopes';
import { DOWNHILL } from './constants';
import {
  buildDownhillTrack,
  pointAtDownhill,
  projectOnDownhill,
  rampHeightAt,
  surfaceHeightAt,
} from './downhillTrack';
import { createSnowball, stepDownhillSnowball } from './projectiles';
import {
  createDownhillBody,
  deriveDownhillAnim,
  stepDownhillSleigh,
} from './stepDownhillSleigh';

const track = buildDownhillTrack(SNOWY_PEAK);
const colliders = createDownhillColliders(SNOWY_PEAK, track);

describe('downhillTrack & SNOWY_PEAK layout', () => {
  it('descends monotonically from summit to base without wraparound', () => {
    expect(track.length).toBeGreaterThan(400);
    expect(track.finishS).toBeGreaterThan(350);
    expect(track.y[0]).toBeGreaterThan(track.y[track.count - 1]);
    for (let i = 1; i < track.count; i += 1) {
      expect(track.y[i]).toBeLessThanOrEqual(track.y[i - 1] + 0.05);
    }
    const clampedStart = pointAtDownhill(track, -100);
    expect(clampedStart.y).toBeCloseTo(track.y[0], 3);
    const clampedEnd = pointAtDownhill(track, track.length + 100);
    expect(clampedEnd.y).toBeCloseTo(track.y[track.count - 1], 3);
  });

  it('keeps jump landing zones clear of static obstacles', () => {
    for (const ramp of SNOWY_PEAK.jumps) {
      for (const obs of SNOWY_PEAK.obstacles) {
        const afterLip = obs.s - ramp.s;
        if (afterLip >= -4 && afterLip <= 18) {
          expect(Math.abs(obs.lateral - ramp.lateral)).toBeGreaterThan(ramp.width / 2);
        }
      }
    }
  });

  it('generates spawns, boost pads, item boxes, and moving hazards on the slope', () => {
    expect(downhillGridSpawns(track, 4)).toHaveLength(4);
    expect(downhillBoostPads(SNOWY_PEAK, track).length).toBe(SNOWY_PEAK.boostPads.length);
    expect(downhillItemBoxes(SNOWY_PEAK, track).length).toBe(16);
    const h0 = downhillMovingHazardPos(track, SNOWY_PEAK.movingHazards[0], 0);
    const h1 = downhillMovingHazardPos(track, SNOWY_PEAK.movingHazards[0], 1);
    expect(h0.lateral).not.toBeCloseTo(h1.lateral, 3);
  });

  it('computes ramp wedge height inside its footprint only', () => {
    const ramp = SNOWY_PEAK.jumps[0];
    expect(rampHeightAt(ramp, ramp.s - ramp.length - 1, ramp.lateral)).toBe(0);
    expect(rampHeightAt(ramp, ramp.s - ramp.length / 2, ramp.lateral)).toBeGreaterThan(0);
    expect(rampHeightAt(ramp, ramp.s, ramp.lateral)).toBeCloseTo(ramp.height, 4);
    expect(rampHeightAt(ramp, ramp.s, ramp.lateral + ramp.width)).toBe(0);
  });
});

describe('stepDownhillSleigh', () => {
  it('auto-accelerates downhill, tucks faster, and brakes slower', () => {
    const spawn = downhillGridSpawns(track, 1)[0];
    const coast = createDownhillBody(spawn.x, spawn.y, spawn.z, spawn.faceY);
    const tuck = createDownhillBody(spawn.x, spawn.y, spawn.z, spawn.faceY);
    const brake = createDownhillBody(spawn.x, spawn.y, spawn.z, spawn.faceY);

    for (let i = 0; i < 60; i += 1) {
      const now = i / 30;
      stepDownhillSleigh(coast, { moveX: 0, moveZ: 0, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, now);
      stepDownhillSleigh(tuck, { moveX: 0, moveZ: -1, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, now);
      stepDownhillSleigh(brake, { moveX: 0, moveZ: 1, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, now);
    }

    expect(coast.speed).toBeGreaterThan(DOWNHILL.baseSpeed * 0.9);
    expect(tuck.speed).toBeGreaterThan(22);
    expect(tuck.tucking).toBe(true);
    expect(coast.tucking).toBe(false);
    expect(brake.tucking).toBe(false);
    expect(brake.speed).toBeLessThan(coast.speed);
    expect(coast.y).toBeLessThan(spawn.y);
  });

  it('bunny-hops and lands under gravity', () => {
    const spawn = downhillGridSpawns(track, 1)[0];
    const body = createDownhillBody(spawn.x, spawn.y, spawn.z, spawn.faceY);
    stepDownhillSleigh(body, { moveX: 0, moveZ: 0, jump: true }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, 0.1);
    expect(body.grounded).toBe(false);
    expect(body.vy).toBeGreaterThan(0);
    expect(deriveDownhillAnim(body, 0.1)).toBe('jump');

    for (let i = 0; i < 45; i += 1) {
      stepDownhillSleigh(body, { moveX: 0, moveZ: 0, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, 0.1 + i / 30);
    }
    expect(body.grounded).toBe(true);
  });

  it('launches airborne with a boost when crossing a jump ramp lip', () => {
    const ramp = SNOWY_PEAK.jumps[0];
    const start = pointAtDownhill(track, ramp.s - ramp.length - 4, ramp.lateral);
    const body = createDownhillBody(start.x, start.y, start.z, start.heading);
    body.speed = DOWNHILL.baseSpeed;
    let launched = false;
    for (let i = 0; i < 60; i += 1) {
      const now = 1 + i / 30;
      stepDownhillSleigh(body, { moveX: 0, moveZ: -1, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, now);
      if (body.rampBoostAt === now) {
        launched = true;
        expect(body.grounded).toBe(false);
        expect(body.vy).toBeGreaterThanOrEqual(ramp.launchVy);
        break;
      }
    }
    expect(launched).toBe(true);
  });

  it('clamps sleds inside snowbank shoulders', () => {
    const p = pointAtDownhill(track, 50, SNOWY_PEAK.width / 2 + SNOWY_PEAK.shoulder + 10);
    const body = createDownhillBody(p.x, p.y, p.z, p.heading);
    stepDownhillSleigh(body, { moveX: 0, moveZ: 0, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, 0);
    const proj = projectOnDownhill(track, body.x, body.z);
    expect(Math.abs(proj.lateral)).toBeLessThanOrEqual(SNOWY_PEAK.width / 2 + SNOWY_PEAK.shoulder + 0.1);
  });

  it('allows jumping over low obstacles and collides when grounded', () => {
    const obs = SNOWY_PEAK.obstacles.find((o) => o.kind === 'snow_rock') ?? SNOWY_PEAK.obstacles[0];
    const p = pointAtDownhill(track, obs.s, obs.lateral);
    const grounded = createDownhillBody(p.x, p.y, p.z, p.heading);
    stepDownhillSleigh(grounded, { moveX: 0, moveZ: 0, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, 0);
    expect(grounded.bumped).toBe(true);

    const high = createDownhillBody(p.x, p.y + obs.height + 0.8, p.z, p.heading);
    high.grounded = false;
    high.vy = 2;
    stepDownhillSleigh(high, { moveX: 0, moveZ: 0, jump: false }, colliders, track, SNOWY_PEAK.jumps, 1 / 30, 0);
    expect(high.bumped).toBe(false);
    expect(surfaceHeightAt(track, SNOWY_PEAK.jumps, p.x, p.z).slopeY).toBeCloseTo(p.y, 1);
  });

  it('steps snowballs down the mountain with elevation', () => {
    const spawn = downhillGridSpawns(track, 1)[0];
    const body = createDownhillBody(spawn.x, spawn.y, spawn.z, spawn.faceY);
    const ball = createSnowball('b1', 'p1', body);
    const startY = ball.y ?? 0;
    for (let i = 0; i < 30; i += 1) stepDownhillSnowball(ball, track, 1 / 30);
    expect((ball.y ?? 0)).toBeLessThan(startY);
  });
});
