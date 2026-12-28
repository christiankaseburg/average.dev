import { act, renderHook, waitFor } from '@testing-library/react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CHARACTER_ASSETS } from '@average.dev/palisade-shared';
import { PalisadeAssetManager } from '../../../../assets/AssetManager';
import type { ModelPreviewEngine } from '../../../../engine/preview/ModelPreviewEngine';
import { useModelViewer } from './useModelViewer';

function createMockManager() {
  return new PalisadeAssetManager({
    fetchImpl: async (url: string) => {
      if (url.endsWith('manifest.json')) {
        return new Response(
          JSON.stringify({
            version: 1,
            assets: {
              character_base: {
                key: 'character_base',
                category: 'character',
                file: 'characters/character_base.glb',
                bytes: 16,
                animations: ['Idle', 'Move', 'Attack'],
              },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(new Uint8Array(8), { status: 200 });
    },
    parseGlbImpl: async () => ({
      scene: new THREE.Group(),
      animations: [
        new THREE.AnimationClip('Idle', 2.0, []),
        new THREE.AnimationClip('Move', 0.8, []),
        new THREE.AnimationClip('Attack', 0.8, []),
      ],
    }),
  });
}

function createFakePreviewEngine(): ModelPreviewEngine {
  const listeners = new Set<() => void>();
  const sampleMetadata = {
    triangles: 3000,
    vertices: 2100,
    dimensions: { width: 0.79, height: 1.7, depth: 0.32 },
    fileBytes: 16,
  };
  let snapshot = {
    activeClip: null as string | null,
    isPlaying: false,
    loop: true,
    availableClips: [
      { name: 'Idle', duration: 2.0 },
      { name: 'Move', duration: 0.8 },
      { name: 'Attack', duration: 0.8 },
    ],
    metadata: sampleMetadata as typeof sampleMetadata | null,
  };
  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    setAsset: vi.fn(() => emit()),
    playClip: vi.fn((clip: string, loop?: boolean) => {
      snapshot = { ...snapshot, activeClip: clip, isPlaying: true, loop: loop ?? snapshot.loop };
      emit();
      return true;
    }),
    stop: vi.fn(() => {
      snapshot = { ...snapshot, isPlaying: false };
      emit();
    }),
    setLoop: vi.fn((loop: boolean) => {
      snapshot = { ...snapshot, loop };
      emit();
    }),
    resetCamera: vi.fn(),
  } as unknown as ModelPreviewEngine;
}

describe('useModelViewer', () => {
  it('loads the selected asset, auto-plays Idle, and forwards Play/Stop/Loop/Clip actions', async () => {
    const manager = createMockManager();
    const fakeEngine = createFakePreviewEngine();
    const { result } = renderHook(() =>
      useModelViewer({
        assets: CHARACTER_ASSETS,
        initialAssetKey: 'character_base',
        autoPlayClip: 'Idle',
        manager,
      })
    );

    act(() => {
      result.current.attachEngine(fakeEngine);
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    expect(result.current.selectedClip).toBe('Idle');
    expect(result.current.isPlaying).toBe(true);
    expect(result.current.isLooping).toBe(true);
    expect(result.current.availableClips).toHaveLength(3);
    expect(result.current.modelMetadata).toEqual({
      triangles: 3000,
      vertices: 2100,
      dimensions: { width: 0.79, height: 1.7, depth: 0.32 },
      fileBytes: 16,
    });

    act(() => {
      result.current.selectClip('Attack');
    });
    expect(result.current.selectedClip).toBe('Attack');

    act(() => {
      result.current.toggleLoop();
    });
    expect(result.current.isLooping).toBe(false);

    act(() => {
      result.current.stop();
    });
    expect(result.current.isPlaying).toBe(false);

    act(() => {
      result.current.play();
    });
    expect(result.current.isPlaying).toBe(true);
    expect(result.current.selectedClip).toBe('Attack');
  });
});
