import { act, renderHook, waitFor } from '@testing-library/react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PalisadeAssetManager } from './AssetManager';
import { useAssetPreloader } from './useAssetPreloader';

function createMockManager(shouldFailRef: { value: boolean }) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith('manifest.json')) {
      return new Response(
        JSON.stringify({
          version: 1,
          assets: {
            character_settler: {
              key: 'character_settler',
              category: 'character',
              file: 'characters/character_settler.glb',
              bytes: 16,
              animations: ['Idle', 'Move', 'Attack'],
            },
          },
        }),
        { status: 200 }
      );
    }
    if (shouldFailRef.value) {
      return new Response('offline', { status: 500 });
    }
    return new Response(new Uint8Array(4), { status: 200 });
  });

  return new PalisadeAssetManager({
    fetchImpl: fetchMock,
    parseGlbImpl: async () => ({ scene: new THREE.Group(), animations: [] }),
  });
}

describe('useAssetPreloader', () => {
  it('preloads keys when enabled and reaches ready status', async () => {
    const manager = createMockManager({ value: false });
    const { result } = renderHook(() =>
      useAssetPreloader(['character_settler'], true, manager)
    );

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });
    expect(result.current.progressPercent).toBe(100);
    expect(result.current.loadedCount).toBe(1);
    expect(result.current.totalCount).toBe(1);
  });

  it('transitions to error on failure and succeeds after calling retry', async () => {
    const shouldFail = { value: true };
    const manager = createMockManager(shouldFail);
    const { result } = renderHook(() =>
      useAssetPreloader(['character_settler'], true, manager)
    );

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });

    shouldFail.value = false;
    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });
  });

  it('stays idle when enabled is false', () => {
    const manager = createMockManager({ value: false });
    const { result } = renderHook(() =>
      useAssetPreloader(['character_settler'], false, manager)
    );
    expect(result.current.status).toBe('idle');
  });
});
