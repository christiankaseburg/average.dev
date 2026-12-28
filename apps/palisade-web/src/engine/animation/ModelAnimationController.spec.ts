import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ModelAnimationController } from './ModelAnimationController';

function createTestClips(): THREE.AnimationClip[] {
  const trackIdle = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0.1, 0]);
  const trackMove = new THREE.VectorKeyframeTrack('.position', [0, 0.5], [0, 0, 0, 0, 0, 1]);
  const trackAttack = new THREE.VectorKeyframeTrack('.position', [0, 0.4], [0, 0, 0, 1, 0, 0]);
  return [
    new THREE.AnimationClip('Idle', 1.0, [trackIdle]),
    new THREE.AnimationClip('Move', 0.5, [trackMove]),
    new THREE.AnimationClip('Attack', 0.4, [trackAttack]),
  ];
}

describe('ModelAnimationController', () => {
  it('lists clips, resolves case-insensitively, plays, switches, loops, and stops', () => {
    const root = new THREE.Group();
    const controller = new ModelAnimationController(root, createTestClips());

    expect(controller.getClipNames()).toEqual(['Idle', 'Move', 'Attack']);
    expect(controller.getClipDuration('Idle')).toBe(1.0);
    expect(controller.hasClip('move')).toBe(true);
    expect(controller.hasClip('Dance')).toBe(false);

    expect(controller.play('idle', { loop: true })).toBe(true);
    expect(controller.getState()).toEqual({
      activeClip: 'Idle',
      isPlaying: true,
      loop: true,
    });

    expect(controller.play('Move', { loop: true, fadeSeconds: 0.1 })).toBe(true);
    expect(controller.getState().activeClip).toBe('Move');
    controller.update(0.05);

    controller.setLoop(false);
    expect(controller.getState().loop).toBe(false);

    controller.stop();
    expect(controller.getState().isPlaying).toBe(false);
    expect(controller.play('Missing')).toBe(false);

    controller.dispose();
  });

  it('notifies finish listeners when a non-looping clip completes', () => {
    const root = new THREE.Group();
    const controller = new ModelAnimationController(root, createTestClips());
    const finishedSpy = vi.fn();
    controller.onFinished(finishedSpy);

    expect(controller.play('Attack', { loop: false, fadeSeconds: 0 })).toBe(true);
    controller.update(0.2);
    controller.update(0.35);

    expect(finishedSpy).toHaveBeenCalledWith('Attack');
    expect(controller.getState().isPlaying).toBe(false);

    controller.dispose();
  });
});
