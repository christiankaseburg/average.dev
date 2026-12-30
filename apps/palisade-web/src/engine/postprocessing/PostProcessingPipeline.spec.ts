import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PostProcessingPipeline } from './PostProcessingPipeline';

describe('PostProcessingPipeline', () => {
  it('falls back cleanly to renderer.render on headless/mock renderers', () => {
    const renderSpy = vi.fn();
    const mockRenderer = {
      render: renderSpy,
      getContext: () => null,
    } as unknown as THREE.WebGLRenderer;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();

    const pipeline = new PostProcessingPipeline(mockRenderer, scene, camera);
    expect(pipeline.isSupported()).toBe(false);
    expect(pipeline.isEnabled()).toBe(false);

    pipeline.configure({
      enabled: true,
      bloomStrength: 0.45,
      bloomThreshold: 0.88,
      bloomRadius: 0.5,
    });
    expect(pipeline.isEnabled()).toBe(false);
    expect(pipeline.getBloomState()).toEqual({
      enabled: false,
      strength: 0.45,
      threshold: 0.88,
      radius: 0.5,
    });

    pipeline.setSize(1280, 720, 1.5);
    pipeline.render();
    expect(renderSpy).toHaveBeenCalledWith(scene, camera);

    pipeline.dispose();
  });

  it('accumulates renderer.info across EffectComposer passes and restores autoReset', () => {
    const info = {
      autoReset: true,
      reset: vi.fn(),
    };
    const mockRenderer = {
      render: vi.fn(),
      getContext: () => ({}),
      info,
    } as unknown as THREE.WebGLRenderer;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();

    const pipeline = new PostProcessingPipeline(mockRenderer, scene, camera);
    let autoResetDuringRender: boolean | null = null;
    const composerRender = vi.fn(() => {
      autoResetDuringRender = info.autoReset;
    });
    // Inject enabled composer state without requiring a real WebGL context in jsdom
    (pipeline as unknown as { enabled: boolean; composer: { render: () => void; dispose: () => void } }).enabled = true;
    (pipeline as unknown as { composer: { render: () => void; dispose: () => void } }).composer = {
      render: composerRender,
      dispose: vi.fn(),
    };

    pipeline.render();
    expect(info.reset).toHaveBeenCalledTimes(1);
    expect(composerRender).toHaveBeenCalledTimes(1);
    expect(autoResetDuringRender).toBe(false);
    expect(info.autoReset).toBe(true);

    pipeline.dispose();
  });
});
