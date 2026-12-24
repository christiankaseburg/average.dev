import { describe, expect, it } from 'vitest';
import { SNOWY_VILLAGE, createSleighColliders, sleighBoostPads, sleighGridSpawns, sleighItemBoxes } from '../layouts/sleighTracks';
import { ITEM_IDS, rollItem } from './items';
import { advanceLapProgress, createLapProgress, lapOf, rankRacers, raceDistance } from './raceProgress';
import { SLEIGH } from './constants';
import { applyBoost, createSleighMovement, spinOut, stepSleigh } from './stepSleigh';
import { createSleighBody } from './sleighBody';
import { collideSleighs } from './stepSleigh';
import { buildTrack, pointAt, projectOnTrack } from './track';
import { createRng } from './testRng';

const track = buildTrack(SNOWY_VILLAGE);
const world = createSleighColliders(SNOWY_VILLAGE, track);
const DT = 1 / 30;

function drive(body: ReturnType<typeof createSleighBody>, input: { moveX: number; moveZ: number; jump: boolean }, seconds: number, start = 0): number {
  let now = start;
  for (let i = 0; i < seconds * 30; i += 1) {
    now += DT;
    stepSleigh(body, input, world, track, DT, now);
  }
  return now;
}

function bodyAt(s: number, lateral = 0) {
  const p = pointAt(track, s, lateral);
  const body = createSleighBody(p.x, 0, p.z, p.heading);
  return body;
}

describe('track', () => {
  it('is a closed loop of sensible length with sane curvature', () => {
    expect(track.length).toBeGreaterThan(350);
    expect(track.length).toBeLessThan(550);
    let minRadius = Infinity;
    for (let i = 0; i < track.count; i += 1) {
      const j = (i + 3) % track.count;
      const dot = track.tx[i] * track.tx[j] + track.tz[i] * track.tz[j];
      const angle = Math.acos(Math.min(1, Math.max(-1, dot)));
      if (angle > 1e-4) minRadius = Math.min(minRadius, (3 * track.step) / angle);
    }
    expect(minRadius).toBeGreaterThan(SNOWY_VILLAGE.width / 2);
  });

  it('projects points back onto the centreline with the right sign', () => {
    const p = pointAt(track, 100, 3);
    const proj = projectOnTrack(track, p.x, p.z);
    expect(proj.s).toBeCloseTo(100, 0);
    expect(proj.lateral).toBeCloseTo(3, 0);
    const left = pointAt(track, 100, -3);
    expect(projectOnTrack(track, left.x, left.z).lateral).toBeCloseTo(-3, 0);
  });

  it('places spawns, item boxes, pads and obstacles on the drivable surface', () => {
    for (const sp of sleighGridSpawns(track, 4)) {
      expect(Math.abs(projectOnTrack(track, sp.x, sp.z).lateral)).toBeLessThan(SNOWY_VILLAGE.width / 2);
    }
    for (const b of sleighItemBoxes(SNOWY_VILLAGE, track)) {
      expect(Math.abs(projectOnTrack(track, b.x, b.z).lateral)).toBeLessThan(SNOWY_VILLAGE.width / 2);
    }
    expect(sleighBoostPads(SNOWY_VILLAGE, track)).toHaveLength(3);
  });
});

describe('stepSleigh', () => {
  const neutral = { moveX: 0, moveZ: 0, jump: false };

  it('auto-accelerates to top speed without holding gas', () => {
    const body = bodyAt(10);
    drive(body, neutral, 4);
    expect(body.speed).toBeGreaterThan(SLEIGH.topSpeed * 0.95);
  });

  it('brakes and reverses when holding down', () => {
    const body = bodyAt(10);
    const now = drive(body, neutral, 3);
    drive(body, { moveX: 0, moveZ: 1, jump: false }, 2, now);
    expect(body.speed).toBeLessThan(0);
  });

  it('is slower offroad and stops at the snowbank', () => {
    const on = bodyAt(10);
    const off = bodyAt(10, 9);
    drive(on, neutral, 1.5);
    drive(off, neutral, 1.5);
    expect(off.speed).toBeLessThan(on.speed);
    const bank = bodyAt(10, 9);
    bank.faceY += Math.PI / 2;
    drive(bank, neutral, 5);
    const proj = projectOnTrack(track, bank.x, bank.z);
    expect(Math.abs(proj.lateral)).toBeLessThanOrEqual(SNOWY_VILLAGE.width / 2 + SNOWY_VILLAGE.shoulder + 0.5);
  });

  it('steers right when moveX is positive', () => {
    const body = bodyAt(10);
    const before = body.faceY;
    drive(body, { moveX: 1, moveZ: 0, jump: false }, 1);
    expect(body.faceY).toBeLessThan(before);
  });

  it('charges a drift and fires a mini-turbo on release', () => {
    const body = bodyAt(10);
    let now = drive(body, neutral, 3);
    // Hold speed constant so leaving the road in the turn cannot cancel the drift in this test.
    const hold = (input: { moveX: number; moveZ: number; jump: boolean }, seconds: number): void => {
      for (let i = 0; i < seconds * 30; i += 1) {
        now += DT;
        body.speed = SLEIGH.topSpeed;
        stepSleigh(body, input, world, track, DT, now);
      }
    };
    hold({ moveX: 1, moveZ: 0, jump: true }, SLEIGH.driftChargeSeconds + 0.3);
    expect(body.driftDir).toBe(1);
    hold({ moveX: 0, moveZ: 0, jump: false }, DT * 2);
    expect(body.boostUntil).toBeGreaterThan(now);
    expect(body.driftBoostAt).toBeGreaterThan(0);
  });

  it('removes steering control while spinning out', () => {
    const body = bodyAt(10);
    drive(body, neutral, 2);
    spinOut(body, 2);
    const heading = body.faceY;
    drive(body, { moveX: 1, moveZ: 0, jump: false }, 0.5, 2);
    expect(body.faceY).toBe(heading);
  });

  it('boosts above top speed', () => {
    const body = bodyAt(10);
    const now = drive(body, neutral, 3);
    applyBoost(body, now, 1.6, 1.45);
    drive(body, neutral, 0.6, now);
    expect(body.speed).toBeGreaterThan(SLEIGH.topSpeed * 1.2);
  });

  it('is deterministic', () => {
    const a = bodyAt(10);
    const b = bodyAt(10);
    const input = { moveX: 0.4, moveZ: 0, jump: false };
    drive(a, input, 3);
    drive(b, input, 3);
    expect(a.x).toBe(b.x);
    expect(a.z).toBe(b.z);
  });

  it('exposes a sleigh movement model that does not allow pushing', () => {
    const model = createSleighMovement(track);
    expect(model.allowsPush).toBe(false);
    expect(model.createBody(0, 0, 0, 0).speed).toBe(0);
  });
});

describe('smooth steering and Mario-Kart drifting', () => {
  const neutral = { moveX: 0, moveZ: 0, jump: false };

  it('eases steering in instead of snapping to full lock', () => {
    const body = bodyAt(10);
    drive(body, neutral, 3);
    const now = 3;
    stepSleigh(body, { moveX: 1, moveZ: 0, jump: false }, world, track, DT, now + DT);
    expect(body.steer).toBeGreaterThan(0);
    expect(body.steer).toBeLessThan(0.5);
    drive(body, { moveX: 1, moveZ: 0, jump: false }, 0.5, now);
    expect(body.steer).toBe(1);
    drive(body, neutral, 0.5, now + 0.5);
    expect(body.steer).toBe(0);
  });

  it('starts a drift without gas and buffers Space pressed before steering', () => {
    const body = bodyAt(10);
    let now = drive(body, neutral, 3);
    stepSleigh(body, { moveX: 0, moveZ: 0, jump: true }, world, track, DT, (now += DT));
    expect(body.driftDir).toBe(0);
    stepSleigh(body, { moveX: 0.5, moveZ: 0, jump: true }, world, track, DT, (now += DT));
    expect(body.driftDir).toBe(1);
  });

  it('modulates drift arc smoothly: counter-steer wide < neutral < turn-in tight', () => {
    const runDrift = (steerX: number) => {
      const body = bodyAt(10);
      let now = drive(body, neutral, 3);
      stepSleigh(body, { moveX: 1, moveZ: 0, jump: true }, world, track, DT, (now += DT));
      const start = body.faceY;
      for (let i = 0; i < 18; i += 1) {
        now += DT;
        body.speed = SLEIGH.topSpeed;
        stepSleigh(body, { moveX: steerX, moveZ: 0, jump: true }, world, track, DT, now);
      }
      return { body, turned: Math.abs(body.faceY - start) };
    };
    const wide = runDrift(-1);
    const mid = runDrift(0);
    const tight = runDrift(1);
    expect(wide.turned).toBeLessThan(mid.turned);
    expect(mid.turned).toBeLessThan(tight.turned);
    expect(tight.body.driftCharge).toBeGreaterThan(wide.body.driftCharge);
  });

  it('keeps drifting smoothly and braking tightens the arc', () => {
    const make = (brake: boolean) => {
      const body = bodyAt(10);
      let now = drive(body, neutral, 3);
      stepSleigh(body, { moveX: 1, moveZ: 0, jump: true }, world, track, DT, (now += DT));
      const start = body.faceY;
      for (let i = 0; i < 12; i += 1) {
        now += DT;
        stepSleigh(body, { moveX: 0, moveZ: brake ? 1 : 0, jump: true }, world, track, DT, now);
      }
      return { body, turned: Math.abs(body.faceY - start) };
    };
    const normal = make(false);
    const braked = make(true);
    expect(normal.body.driftDir).toBe(1);
    expect(braked.body.driftDir).toBe(1);
    expect(braked.turned).toBeGreaterThan(normal.turned);
    expect(braked.body.speed).toBeLessThan(normal.body.speed);
  });
});

describe('sleigh collisions', () => {
  function pair(gap: number, speedA: number, speedB: number) {
    const a = bodyAt(100, -gap / 2);
    const b = bodyAt(100, gap / 2);
    a.speed = speedA;
    b.speed = speedB;
    a.vx = Math.sin(a.faceY) * speedA;
    a.vz = Math.cos(a.faceY) * speedA;
    b.vx = Math.sin(b.faceY) * speedB;
    b.vz = Math.cos(b.faceY) * speedB;
    return { a, b };
  }

  it('does nothing when the sleighs are apart', () => {
    const { a, b } = pair(6, 10, 10);
    expect(collideSleighs([a, b], 1)).toEqual([]);
    expect(a.kickX + a.kickZ).toBe(0);
  });

  it('separates overlapping sleighs and kicks them away from each other', () => {
    const { a, b } = pair(1.5, 12, 6);
    // Put them on a collision course side by side: drive a into b sideways.
    a.vx += 4;
    b.vx -= 4;
    const hits = collideSleighs([a, b], 1);
    expect(hits).toHaveLength(1);
    expect(hits[0].strength).toBeGreaterThan(1.5);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThanOrEqual(SLEIGH.radius * 2 - 1e-6);
    expect(Math.hypot(a.kickX, a.kickZ)).toBeGreaterThan(0);
    expect(Math.hypot(b.kickX, b.kickZ)).toBeGreaterThan(0);
  });

  it('bounces the lighter sleigh harder when the other has the Golden Bell', () => {
    const plain = pair(1.4, 10, 10);
    const bell = pair(1.4, 10, 10);
    for (const { a, b } of [plain, bell]) {
      a.vx += 3;
      b.vx -= 3;
    }
    bell.b.bellUntil = 100;
    collideSleighs([plain.a, plain.b], 1);
    collideSleighs([bell.a, bell.b], 1);
    expect(Math.hypot(bell.a.kickX, bell.a.kickZ)).toBeGreaterThan(Math.hypot(plain.a.kickX, plain.a.kickZ));
  });

  it('rate-limits bump events per sleigh', () => {
    const { a, b } = pair(1.5, 10, 10);
    a.vx += 4;
    b.vx -= 4;
    expect(collideSleighs([a, b], 1)).toHaveLength(1);
    a.vx += 4;
    b.vx -= 4;
    a.x = b.x - 1.5;
    expect(collideSleighs([a, b], 1.1)).toHaveLength(0);
  });
});

describe('items', () => {
  it('rolls every item in solo and respects place odds', () => {
    const rng = createRng(7);
    const seenSolo = new Set(Array.from({ length: 400 }, () => rollItem(1, 1, rng)));
    expect(seenSolo.size).toBe(ITEM_IDS.length);
    const first = new Set(Array.from({ length: 400 }, () => rollItem(1, 4, rng)));
    expect(first.has('golden_bell')).toBe(false);
    expect(first.has('triple_turbo')).toBe(false);
    const last = new Set(Array.from({ length: 800 }, () => rollItem(4, 4, rng)));
    expect(last.has('golden_bell')).toBe(true);
  });
});

describe('lap progress', () => {
  function walk(progress: ReturnType<typeof createLapProgress>, from: number, to: number): number[] {
    const laps: number[] = [];
    const dir = Math.sign(to - from);
    for (let s = from; dir > 0 ? s <= to : s >= to; s += dir * 5) {
      const lap = advanceLapProgress(progress, track, ((s % track.length) + track.length) % track.length);
      if (lap !== null) laps.push(lap);
    }
    return laps;
  }

  it('counts a lap once per full circuit starting from the grid', () => {
    const p = createLapProgress();
    const laps = walk(p, track.length - 10, track.length * 4 + 20);
    expect(laps).toEqual([1, 2, 3, 4]);
    expect(lapOf(p, SNOWY_VILLAGE.sectors)).toBe(4);
  });

  it('gives no credit for reversing over the line', () => {
    const p = createLapProgress();
    walk(p, track.length - 10, track.length + 30);
    expect(lapOf(p, SNOWY_VILLAGE.sectors)).toBe(1);
    walk(p, track.length + 30, track.length - 40);
    expect(lapOf(p, SNOWY_VILLAGE.sectors)).toBe(0);
  });

  it('ignores teleport-like shortcuts across sectors', () => {
    const p = createLapProgress();
    advanceLapProgress(p, track, 5);
    const before = p.g;
    advanceLapProgress(p, track, track.length * 0.5 + 1);
    expect(p.g).toBe(before);
  });

  it('ranks finishers first, then by distance', () => {
    expect(
      rankRacers([
        { id: 'a', distance: 500, finishRank: null },
        { id: 'b', distance: 100, finishRank: 1 },
        { id: 'c', distance: 700, finishRank: null },
      ])
    ).toEqual(['b', 'c', 'a']);
    const p = createLapProgress();
    expect(raceDistance(p, track, track.length - 8)).toBeCloseTo(-8, 5);
  });
});
