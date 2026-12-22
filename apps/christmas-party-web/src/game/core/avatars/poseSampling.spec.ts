import { describe, expect, it } from 'vitest';
import { createBox } from '@average.dev/christmas-party-shared';
import { TransformBuffer, type TransformSample } from '../../../state/transformBuffer';
import { createPose } from '../poses';
import { groundHeightAt, writeInterpolatedPose } from './poseSampling';

function sample(t: number, x: number, anim: TransformSample['anim'] = 'run'): TransformSample {
  return {
    t,
    x,
    y: 0,
    z: 0,
    rotY: 0,
    vx: 0,
    vz: 0,
    anim,
    state: '',
    stateTimer: 0,
    lastInputSeq: 0,
    active: true,
  };
}

describe('writeInterpolatedPose', () => {
  it('interpolates between server samples into a reused pose object', () => {
    const buffer = new TransformBuffer();
    buffer.push('p:a', sample(1, 0));
    buffer.push('p:a', sample(1.1, 10));
    const pose = createPose();
    expect(writeInterpolatedPose(buffer, 'a', pose, 1.05)).toBe(true);
    expect(pose.valid).toBe(true);
    expect(pose.x).toBeCloseTo(5, 5);
    expect(pose.grounded).toBe(true);
  });

  it('marks airborne anims and unknown players', () => {
    const buffer = new TransformBuffer();
    buffer.push('p:a', sample(1, 0, 'jump'));
    const pose = createPose();
    writeInterpolatedPose(buffer, 'a', pose, 5);
    expect(pose.grounded).toBe(false);
    expect(writeInterpolatedPose(buffer, 'missing', pose, 1)).toBe(false);
    expect(pose.valid).toBe(false);
  });
});

describe('groundHeightAt', () => {
  it('finds the top of an active box under the point and ignores inactive ones', () => {
    const tile = createBox('t', 0, -0.25, 0, 2, 0.5, 2);
    expect(groundHeightAt([tile], 0.5, 0.5, 0)).toBe(0);
    expect(groundHeightAt([tile], 5, 0, 0)).toBe(Number.NEGATIVE_INFINITY);
    tile.active = false;
    expect(groundHeightAt([tile], 0.5, 0.5, 0)).toBe(Number.NEGATIVE_INFINITY);
  });

  it('ignores surfaces far above the player', () => {
    const wall = createBox('w', 0, 1, 0, 2, 2, 2);
    expect(groundHeightAt([wall], 0, 0, 0)).toBe(Number.NEGATIVE_INFINITY);
  });
});
