import { describe, expect, it } from 'vitest';
import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D, LoopOnce, LoopRepeat } from 'three';
import type { PlayerAnimState } from '@average.dev/christmas-party-shared';
import {
  AnimationController,
  CLIP_FOR_ANIM,
  clipSpecFor,
  resolveClipName,
} from './AnimationController';

const ALL_ANIMS: PlayerAnimState[] = [
  'idle',
  'run',
  'jump',
  'fall',
  'push',
  'knocked',
  'getup',
  'celebrate',
  'sad',
  'eliminated',
];

function makeClip(name: string): AnimationClip {
  return new AnimationClip(name, 1, [new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])]);
}

describe('clip mapping', () => {
  it('maps each server anim state to the contract clip names', () => {
    expect(clipSpecFor('idle').name).toBe('Idle');
    expect(clipSpecFor('run').name).toBe('Run');
    expect(clipSpecFor('jump').name).toBe('Jump');
    expect(clipSpecFor('fall').name).toBe('Fall');
    expect(clipSpecFor('push').name).toBe('Push');
    expect(clipSpecFor('knocked').name).toBe('Knocked');
    expect(clipSpecFor('getup').name).toBe('GetUp');
    expect(clipSpecFor('celebrate').name).toBe('Celebrate');
    expect(clipSpecFor('sad').name).toBe('Sad');
    expect(clipSpecFor('eliminated').name).toBe('Sad');
    expect(clipSpecFor('').name).toBe('Idle');
  });

  it('covers every PlayerAnimState and marks one-shots', () => {
    expect(Object.keys(CLIP_FOR_ANIM).sort()).toEqual([...ALL_ANIMS].sort());
    expect(CLIP_FOR_ANIM.push.loop).toBe(false);
    expect(CLIP_FOR_ANIM.knocked.loop).toBe(false);
    expect(CLIP_FOR_ANIM.getup.loop).toBe(false);
    expect(CLIP_FOR_ANIM.run.loop).toBe(true);
  });

  it('falls back when a clip is missing', () => {
    expect(resolveClipName(CLIP_FOR_ANIM.celebrate, new Set(['Idle']))).toBe('Idle');
    expect(resolveClipName(CLIP_FOR_ANIM.celebrate, new Set(['Celebrate', 'Idle']))).toBe('Celebrate');
    expect(resolveClipName(CLIP_FOR_ANIM.run, new Set())).toBeNull();
  });
});

describe('AnimationController', () => {
  it('plays loops and one-shots with the right loop mode and clamping', () => {
    const root = new Object3D();
    const mixer = new AnimationMixer(root);
    const clips = ['Idle', 'Run', 'Knocked', 'GetUp'].map(makeClip);
    const controller = new AnimationController(mixer, clips);

    controller.set('run');
    expect(controller.activeClip).toBe('Run');
    const run = mixer.clipAction(clips[1]);
    expect(run.loop).toBe(LoopRepeat);

    controller.set('knocked');
    const knocked = mixer.clipAction(clips[2]);
    expect(controller.activeClip).toBe('Knocked');
    expect(knocked.loop).toBe(LoopOnce);
    expect(knocked.clampWhenFinished).toBe(true);

    controller.set('knocked');
    controller.update(0.05);
    expect(controller.activeClip).toBe('Knocked');

    controller.set('getup');
    expect(controller.activeClip).toBe('GetUp');
  });

  it('uses fallbacks and survives a model with no matching clips', () => {
    const mixer = new AnimationMixer(new Object3D());
    const controller = new AnimationController(mixer, [makeClip('Idle')]);
    controller.set('celebrate');
    expect(controller.activeClip).toBe('Idle');

    const empty = new AnimationController(new AnimationMixer(new Object3D()), []);
    expect(() => empty.set('run')).not.toThrow();
    expect(empty.activeClip).toBeNull();
  });
});
