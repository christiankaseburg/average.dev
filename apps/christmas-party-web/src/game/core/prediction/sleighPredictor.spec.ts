import { describe, expect, it } from 'vitest';
import {
  SIM_DT,
  SNOWY_VILLAGE,
  buildTrack,
  createSleighColliders,
  createSleighMovement,
  pointAt,
  type RacerSnapshot,
  type SleighBody,
} from '@average.dev/christmas-party-shared';
import { LocalPredictor, type PredictedPose, type ServerSample } from './localPredictor';

const track = buildTrack(SNOWY_VILLAGE);
const movement = createSleighMovement(track);
const colliders = createSleighColliders(SNOWY_VILLAGE, track);

function racer(overrides: Partial<RacerSnapshot> = {}): RacerSnapshot {
  return {
    lap: 1, place: 1, item: '', itemCharges: 0, speed: 15, driftDir: 0, driftCharge: 0, boostLeft: 0,
    boostPower: 0, spinLeft: 0, invincibleLeft: 0, shieldLeft: 0, bellLeft: 0, finishTime: 0,
    steer: 0, kickX: 0, kickZ: 0, ...overrides,
  };
}

function sample(t: number, seq: number, r: RacerSnapshot): ServerSample {
  const p = pointAt(track, 40);
  return { t, x: p.x, y: 0, z: p.z, rotY: p.heading, vx: Math.sin(p.heading) * 15, vz: Math.cos(p.heading) * 15, anim: 'run', active: true, lastInputSeq: seq, racer: r };
}

describe('LocalPredictor with the sleigh model', () => {
  it('interpolates the heading between fixed steps instead of stepping at 30 Hz', () => {
    const predictor = new LocalPredictor(colliders, movement);
    predictor.follow(sample(1, 0, racer()));
    predictor.resume(predictor.body.x, 0, predictor.body.z);
    const input = { seq: 1, moveX: 1, moveZ: -1, jump: false };
    predictor.step(input);
    predictor.step({ ...input, seq: 2 });
    const out: PredictedPose = { x: 0, y: 0, z: 0, rotY: 0, vx: 0, vz: 0, grounded: true };
    predictor.writePose(0, out);
    const start = out.rotY;
    predictor.writePose(0.5, out);
    const mid = out.rotY;
    predictor.writePose(1, out);
    const end = out.rotY;
    expect(end).not.toBe(start);
    expect(mid).toBeGreaterThan(Math.min(start, end));
    expect(mid).toBeLessThan(Math.max(start, end));
  });

  it('restores eased steering from the server so replays match it', () => {
    const predictor = new LocalPredictor(colliders, movement);
    predictor.follow(sample(1, 0, racer({ steer: 0.6 })));
    expect((predictor.body as SleighBody).steer).toBeCloseTo(0.6);
    predictor.resume(predictor.body.x, 0, predictor.body.z);
    predictor.step({ seq: 1, moveX: 0.6, moveZ: -1, jump: false });
    predictor.reconcile(sample(1 + SIM_DT, 0, racer({ steer: 0.6 })));
    expect((predictor.body as SleighBody).steer).toBeGreaterThan(0.55);
    expect(predictor.lastError).toBeLessThan(0.3);
  });
});
