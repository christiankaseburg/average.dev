import { act, renderHook, waitFor } from '@testing-library/react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PalisadeAssetManager } from '../../../assets/AssetManager';
import type { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import { useStructureViewer } from './useStructureViewer';

function createMockManager(options?: { shouldFail?: () => boolean }) {
  const loadedFiles: string[] = [];
  const manager = new PalisadeAssetManager({
    fetchImpl: async (url: string) => {
      if (url.endsWith('manifest.json')) {
        return new Response(
          JSON.stringify({
            version: 1,
            assets: {
              wood_wall_straight: {
                key: 'wood_wall_straight',
                category: 'structure',
                file: 'structures/wood_wall_straight.glb',
                bytes: 16,
                animations: [],
              },
              wood_wall_arm: {
                key: 'wood_wall_arm',
                category: 'structure',
                file: 'structures/wood_wall_arm.glb',
                bytes: 16,
                animations: [],
              },
              wood_wall_post: {
                key: 'wood_wall_post',
                category: 'structure',
                file: 'structures/wood_wall_post.glb',
                bytes: 16,
                animations: [],
              },
              wood_tower: {
                key: 'wood_tower',
                category: 'structure',
                file: 'structures/wood_tower.glb',
                bytes: 16,
                animations: [],
              },
            },
          }),
          { status: 200 }
        );
      }
      loadedFiles.push(url);
      if (options?.shouldFail?.()) {
        return new Response('boom', { status: 500 });
      }
      return new Response(new Uint8Array(8), { status: 200 });
    },
    parseGlbImpl: async () => {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 1.9, 0.34),
        new THREE.MeshStandardMaterial()
      );
      mesh.position.y = 0.95;
      group.add(mesh);
      return { scene: group, animations: [] };
    },
  });
  return { manager, loadedFiles };
}

function createFakePreviewEngine() {
  const listeners = new Set<() => void>();
  const setAsset = vi.fn((instance: { bytes?: number } | null) => {
    snapshot.metadata = instance
      ? {
          triangles: 12,
          vertices: 24,
          dimensions: { width: 1.0, height: 1.9, depth: 0.34 },
          fileBytes: instance.bytes ?? null,
        }
      : null;
  });
  const setPreviewPlugin = vi.fn();
  const snapshot = {
    activeClip: null as string | null,
    isPlaying: false,
    loop: true,
    availableClips: [],
    metadata: null as {
      triangles: number;
      vertices: number;
      dimensions: { width: number; height: number; depth: number };
      fileBytes: number | null;
    } | null,
  };
  const engine = {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    setAsset,
    setPreviewPlugin,
    playClip: vi.fn(() => false),
    stop: vi.fn(),
    setLoop: vi.fn(),
    resetCamera: vi.fn(),
  } as unknown as ModelPreviewEngine;
  return { engine, setAsset, setPreviewPlugin };
}

describe('useStructureViewer', () => {
  it('renders procedural wall immediately and rebuilds when switching wall shapes', async () => {
    const { manager, loadedFiles } = createMockManager();
    const { engine, setAsset } = createFakePreviewEngine();
    const { result } = renderHook(() =>
      useStructureViewer({
        initialStructureId: 'wall',
        initialScaleReferenceMode: 'off',
        manager,
      })
    );

    act(() => {
      result.current.attachEngine(engine);
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    expect(loadedFiles).toHaveLength(0);
    expect(result.current.isAutoTilingWall).toBe(true);
    expect(setAsset).toHaveBeenCalledTimes(1);

    for (const shape of ['corner', 'tee', 'cross'] as const) {
      act(() => {
        result.current.selectWallShape(shape);
      });
    }

    await waitFor(() => {
      expect(setAsset).toHaveBeenCalledTimes(4);
    });
  });

  it('loads all 3 GLB pieces for modular wood_wall and assembles isolated and corner shapes', async () => {
    const { manager, loadedFiles } = createMockManager();
    const { engine, setAsset } = createFakePreviewEngine();
    const { result } = renderHook(() =>
      useStructureViewer({
        initialStructureId: 'wood_wall',
        initialScaleReferenceMode: 'off',
        manager,
      })
    );

    act(() => {
      result.current.attachEngine(engine);
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    expect(loadedFiles).toHaveLength(3);
    expect(setAsset).toHaveBeenCalledTimes(1);
    // Isolated shape uses only wood_wall_straight (16 bytes)
    expect(result.current.modelMetadata?.fileBytes).toBe(16);

    act(() => {
      result.current.selectWallShape('corner');
    });

    await waitFor(() => {
      expect(setAsset).toHaveBeenCalledTimes(2);
    });
    // Corner shape uses 1 post + 2 arms; fileBytes deduplicates to post (16) + arm (16) = 32
    expect(result.current.modelMetadata?.fileBytes).toBe(32);
  });

  it('loads single-model wood_tower with asset catalog previewConfig and toggles scale reference mode', async () => {
    const { manager } = createMockManager();
    const { engine, setAsset, setPreviewPlugin } = createFakePreviewEngine();
    const { result } = renderHook(() =>
      useStructureViewer({ initialStructureId: 'wood_tower', manager })
    );

    act(() => {
      result.current.attachEngine(engine);
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    expect(setPreviewPlugin).toHaveBeenCalled();
    expect(result.current.scaleReferenceMode).toBe('hero_and_fence');
    act(() => {
      result.current.selectScaleReferenceMode('ruler');
    });
    expect(result.current.scaleReferenceMode).toBe('ruler');

    expect(setAsset).toHaveBeenCalledTimes(1);
    expect(setAsset.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        cameraDistance: 8.8,
        pedestalSize: 3.6,
        showFacingArrow: true,
      })
    );
  });

  it('transitions to error on load failure and recovers on retry', async () => {
    let fail = true;
    const { manager } = createMockManager({ shouldFail: () => fail });
    const { engine, setAsset } = createFakePreviewEngine();
    const { result } = renderHook(() =>
      useStructureViewer({ initialStructureId: 'wood_tower', manager })
    );

    act(() => {
      result.current.attachEngine(engine);
    });

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });
    expect(result.current.error).toContain('wood_tower');

    fail = false;
    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });
    expect(setAsset).toHaveBeenCalledTimes(1);
  });
});
