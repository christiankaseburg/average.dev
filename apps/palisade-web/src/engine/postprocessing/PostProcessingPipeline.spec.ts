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
});
