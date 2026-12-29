import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ModelAnimationController } from './ModelAnimationController';

function createFixture() {
  const root = new THREE.Group();
  const track = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 1, 0, 0]);
  const punch1Track = new THREE.VectorKeyframeTrack('.position', [0, 0.5], [0, 0, 0, 0.5, 0, 0]);
  const punch2Track = new THREE.VectorKeyframeTrack('.position', [0, 0.6], [0, 0, 0, -0.5, 0, 0]);
  const clips = [
    new THREE.AnimationClip('Idle', 1.0, [track]),
    new THREE.AnimationClip('Run', 0.8, [track]),
    new THREE.AnimationClip('Attack_Punch_1', 0.5, [punch1Track]),
    new THREE.AnimationClip('Attack_Punch_2', 0.6, [punch2Track]),
  ];
  return { root, clips };
}

describe('ModelAnimationController', () => {
  it('lists clips, plays looping clips, and transitions smoothly', () => {
    const { root, clips } = createFixture();
    const controller = new ModelAnimationController(root, clips);

    expect(controller.getClipNames()).toEqual([
      'Idle',
      'Run',
      'Attack_Punch_1',
      'Attack_Punch_2',
    ]);
    expect(controller.hasClip('idle')).toBe(true);
    expect(controller.getClipDuration('Idle')).toBe(1.0);

    expect(controller.play('Idle', { loop: true, fadeSeconds: 0 })).toBe(true);
    expect(controller.getState()).toEqual({
      activeClip: 'Idle',
      isPlaying: true,
      loop: true,
    });

    expect(controller.play('Run', { loop: true, fadeSeconds: 0.1 })).toBe(true);
    expect(controller.getState().activeClip).toBe('Run');

    controller.update(0.25);
    expect(root.position.x).toBeGreaterThan(0);

    controller.stop();
    expect(controller.getState().isPlaying).toBe(false);
    controller.dispose();
  });

  it('plays one-shot clips and notifies finished listeners', () => {
    const { root, clips } = createFixture();
    const controller = new ModelAnimationController(root, clips);
    const finishedSpy = vi.fn();
    controller.onFinished(finishedSpy);

    expect(controller.play('Attack_Punch_1', { loop: false, fadeSeconds: 0 })).toBe(true);
    controller.update(0.3);
    controller.update(0.35);

    expect(finishedSpy).toHaveBeenCalledWith('Attack_Punch_1');
    expect(controller.getState().isPlaying).toBe(false);
    controller.dispose();
  });

  it('chains a 2-hit punch combo sequence at combo cancel progress and blends back to Idle', () => {
    const { root, clips } = createFixture();
    const controller = new ModelAnimationController(root, clips);
    const clipChanges: Array<string | null> = [];
    controller.onClipChange((clip) => clipChanges.push(clip));

    expect(
      controller.playSequence(
        [
          { clipName: 'Attack_Punch_1', triggerNextAtProgress: 0.6, fadeSeconds: 0.08 },
          { clipName: 'Attack_Punch_2', triggerNextAtProgress: 0.85, fadeSeconds: 0.1 },
        ],
        'Idle'
      )
    ).toBe(true);
    expect(controller.getState().activeClip).toBe('Attack_Punch_1');

    // Advance past 60% of 0.5s (= 0.3s) to cross-fade into hit 2
    controller.update(0.32);
    expect(controller.getState().activeClip).toBe('Attack_Punch_2');

    // Advance past end of 0.6s hit 2 to blend back to looping Idle
    controller.update(0.4);
    controller.update(0.4);
    expect(controller.getState().activeClip).toBe('Idle');
    expect(controller.getState().loop).toBe(true);
    expect(controller.getState().isPlaying).toBe(true);
    expect(clipChanges).toEqual(['Attack_Punch_1', 'Attack_Punch_2', 'Idle']);

    controller.dispose();
  });

  it('cancels an active combo sequence on manual stop or play', () => {
    const { root, clips } = createFixture();
    const controller = new ModelAnimationController(root, clips);

    controller.playSequence(
      [
        { clipName: 'Attack_Punch_1', triggerNextAtProgress: 0.6, fadeSeconds: 0.05 },
        { clipName: 'Attack_Punch_2', triggerNextAtProgress: 0.9, fadeSeconds: 0.05 },
      ],
      'Idle'
    );
    controller.stop();
    controller.update(1.0);
    expect(controller.getState().isPlaying).toBe(false);
    expect(controller.getState().activeClip).toBe('Attack_Punch_1');

    controller.dispose();
  });

  it('returns false for missing clips and safely no-ops after dispose', () => {
    const { root, clips } = createFixture();
    const controller = new ModelAnimationController(root, clips);

    expect(controller.play('MissingClip')).toBe(false);
    expect(controller.playSequence([{ clipName: 'MissingClip' }])).toBe(false);
    controller.dispose();
    expect(controller.play('Idle')).toBe(false);
  });

  it('layers lower-body Walk and upper-body Attack on disjoint bone tracks and promotes seamlessly', () => {
    const root = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'mixamorigHips';
    const spine = new THREE.Bone();
    spine.name = 'mixamorigSpine2';
    hips.add(spine);
    root.add(hips);

    const idleClips = [
      new THREE.AnimationClip('Idle', 1.0, [
        new THREE.VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 0, 0, 0, 0.01, 0]),
        new THREE.QuaternionKeyframeTrack('mixamorigSpine2.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      ]),
      new THREE.AnimationClip('Walk', 1.0, [
        new THREE.VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 0, 0, 1, 0, 0]),
        new THREE.QuaternionKeyframeTrack('mixamorigSpine2.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      ]),
      new THREE.AnimationClip('Attack_Sword_1', 0.8, [
        new THREE.VectorKeyframeTrack('mixamorigHips.position', [0, 0.8], [0, 0, 0, -5, 0, 0]),
        new THREE.QuaternionKeyframeTrack('mixamorigSpine2.quaternion', [0, 0.8], [0, 0, 0, 1, 0, 0.707, 0, 0.707]),
      ]),
    ];

    const controller = new ModelAnimationController(root, idleClips);
    expect(
      controller.playLayered('Walk', 'Attack_Sword_1', {
        fadeSeconds: 0,
        lowerTimeScale: 0.9,
        upperTimeScale: 1,
      })
    ).toBe(true);
    expect(controller.isLayered()).toBe(true);
    expect(controller.getState().activeClip).toBe('Attack_Sword_1');

    // Hips comes from Walk (+X), NOT Attack_Sword_1 (-5 X); Spine2 rotates from Attack_Sword_1!
    controller.update(0.4);
    expect(hips.position.x).toBeGreaterThan(0);
    expect(spine.quaternion.y).toBeGreaterThan(0.2);
    expect(controller.getActiveProgress()).toBeCloseTo(0.5, 2);

    // Lower body updates cleanly without interrupting upper-body attack progress
    expect(controller.updateLowerBody('Idle', { fadeSeconds: 0, timeScale: 1 })).toBe(true);
    expect(controller.getActiveProgress()).toBeCloseTo(0.5, 2);

    // Returning to full-body Idle clears layered state cleanly
    expect(controller.play('Idle', { loop: true, fadeSeconds: 0 })).toBe(true);
    expect(controller.isLayered()).toBe(false);

    // Start full-body attack then promote mid-swing -> preserves progress
    expect(controller.play('Attack_Sword_1', { loop: false, fadeSeconds: 0 })).toBe(true);
    controller.update(0.32);
    expect(controller.promoteToLayered('Walk', { fadeSeconds: 0 })).toBe(true);
    expect(controller.isLayered()).toBe(true);
    expect(controller.getActiveProgress()).toBeCloseTo(0.4, 2);

    controller.dispose();
  });

  it('shares WeakMap-cached split clips across multiple controllers using the same source clip', () => {
    const walkClip = new THREE.AnimationClip('Walk', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0, 0, 0, 0, 1]),
    ]);
    const atkClip = new THREE.AnimationClip('Attack_Sword_1', 1, [
      new THREE.VectorKeyframeTrack('RightArm.position', [0, 1], [0, 0, 0, 1, 0, 0]),
    ]);
    const a = new ModelAnimationController(new THREE.Group(), [walkClip, atkClip]);
    const b = new ModelAnimationController(new THREE.Group(), [walkClip, atkClip]);

    expect(a.playLayered('Walk', 'Attack_Sword_1')).toBe(true);
    expect(b.playLayered('Walk', 'Attack_Sword_1')).toBe(true);
    expect(a.isLayered()).toBe(true);
    expect(b.isLayered()).toBe(true);

    a.dispose();
    b.dispose();
  });
});
