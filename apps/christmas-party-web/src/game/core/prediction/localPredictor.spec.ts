import { describe, expect, it } from 'vitest';
import {
  SIM_DT,
  createBody,
  createFrostyColliders,
  stepPlayer,
  type PlayerBody,
} from '@average.dev/christmas-party-shared';
import {
  LocalPredictor,
  RECONCILE_CONFIG,
  shouldPredict,
  type PredictedPose,
  type ServerSample,
} from './localPredictor';

const IDLE = { moveX: 0, moveZ: 0, jump: false };

function sampleOf(body: PlayerBody, seq: number, t: number): ServerSample {
  return {
    t,
    x: body.x,
    y: body.y,
    z: body.z,
    rotY: body.faceY,
    vx: body.vx,
    vz: body.vz,
    anim: 'run',
    active: true,
    lastInputSeq: seq,
  };
}

/** A server body settled on the tile centred at (1, 1) and a predictor following it. */
function setup() {
  const colliders = createFrostyColliders();
  const server = createBody(1, 0, 1);
  for (let i = 0; i < 4; i += 1) stepPlayer(server, IDLE, colliders, SIM_DT, i * SIM_DT);
  const predictor = new LocalPredictor(colliders);
  predictor.follow({ ...sampleOf(server, 0, 0), anim: 'idle' });
  predictor.resume(server.x, server.y, server.z);
  return { colliders, server, predictor };
}

function pose(predictor: LocalPredictor): PredictedPose {
  const out: PredictedPose = { x: 0, y: 0, z: 0, rotY: 0, vx: 0, vz: 0, grounded: false };
  predictor.writePose(1, out);
  return out;
}

describe('LocalPredictor', () => {
  it('matches the server when the same inputs were applied (no visual error)', () => {
    const { colliders, server, predictor } = setup();
    for (let seq = 1; seq <= 10; seq += 1) {
      const input = { seq, moveX: 1, moveZ: 0, jump: false };
      predictor.step(input);
      if (seq <= 6) stepPlayer(server, input, colliders, SIM_DT, seq * SIM_DT);
    }
    const before = pose(predictor);
    const error = predictor.reconcile(sampleOf(server, 6, 1));
    expect(error).toBeLessThan(1e-6);
    expect(predictor.visualOffset).toBeLessThan(1e-6);
    expect(predictor.pendingCount).toBe(4);
    const after = pose(predictor);
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.z).toBeCloseTo(before.z, 5);
  });

  it('smooths small errors without a visible pop and decays them', () => {
    const { server, predictor } = setup();
    predictor.step({ seq: 1, moveX: 0, moveZ: 0, jump: false });
    const before = pose(predictor);
    const sample = sampleOf(server, 1, 1);
    sample.x += 0.2;
    const error = predictor.reconcile(sample);
    expect(error).toBeGreaterThan(0.1);
    expect(error).toBeLessThan(RECONCILE_CONFIG.smoothMax);
    const after = pose(predictor);
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(predictor.visualOffset).toBeGreaterThan(0.1);
    for (let i = 0; i < 60; i += 1) predictor.smooth(1 / 60);
    expect(predictor.visualOffset).toBeLessThan(0.01);
    expect(pose(predictor).x).toBeCloseTo(sample.x, 1);
  });

  it('hard-snaps large errors', () => {
    const { server, predictor } = setup();
    predictor.step({ seq: 1, moveX: 1, moveZ: 0, jump: false });
    const sample = sampleOf(server, 1, 1);
    sample.x += 4;
    const error = predictor.reconcile(sample);
    expect(error).toBeGreaterThan(RECONCILE_CONFIG.hardSnap);
    expect(predictor.visualOffset).toBe(0);
    expect(pose(predictor).x).toBeCloseTo(sample.x, 3);
  });

  it('replays only unacknowledged inputs', () => {
    const { server, predictor } = setup();
    for (let seq = 1; seq <= 5; seq += 1) predictor.step({ seq, moveX: 0, moveZ: -1, jump: false });
    predictor.reconcile(sampleOf(server, 3, 1));
    expect(predictor.pendingCount).toBe(2);
    predictor.reconcile(sampleOf(server, 5, 1.1));
    expect(predictor.pendingCount).toBe(0);
  });

  it('keeps its simulation clock monotonic across reconciles', () => {
    const { server, predictor } = setup();
    let last = predictor.now;
    for (let seq = 1; seq <= 8; seq += 1) {
      predictor.step({ seq, moveX: 1, moveZ: 0, jump: false });
      expect(predictor.now).toBeGreaterThan(last);
      last = predictor.now;
      if (seq % 3 === 0) predictor.reconcile(sampleOf(server, seq - 2, seq));
      expect(predictor.now).toBe(last);
    }
  });

  it('falls through colliders that were deactivated (falling tiles)', () => {
    const { colliders, predictor } = setup();
    const tile = colliders.find((c) => c.id === 'tile_3_3');
    expect(tile).toBeDefined();
    if (tile) tile.active = false;
    for (let i = 0; i < 20; i += 1) predictor.step({ seq: i + 1, moveX: 0, moveZ: 0, jump: false });
    expect(predictor.body.y).toBeLessThan(-1);
  });

  it('shouldPredict is false when paused, inactive or server-controlled', () => {
    expect(shouldPredict({ anim: 'run', active: true }, false)).toBe(true);
    expect(shouldPredict({ anim: 'jump', active: true }, false)).toBe(true);
    expect(shouldPredict({ anim: 'run', active: true }, true)).toBe(false);
    expect(shouldPredict({ anim: 'run', active: false }, false)).toBe(false);
    for (const anim of ['knocked', 'getup', 'eliminated', 'celebrate', 'sad'] as const) {
      expect(shouldPredict({ anim, active: true }, false)).toBe(false);
    }
  });

  it('follow() snaps the body to the server and clears pending inputs', () => {
    const { server, predictor } = setup();
    predictor.step({ seq: 1, moveX: 1, moveZ: 0, jump: false });
    const sample = sampleOf(server, 1, 2);
    sample.x = 3;
    predictor.follow(sample);
    expect(predictor.body.x).toBe(3);
    expect(predictor.pendingCount).toBe(0);
    expect(predictor.following).toBe(true);
    expect(predictor.isNewSample(sample)).toBe(false);
  });
});
