import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_MODEL_URLS } from '../components/arena/character/characterAssets';
import {
  resetAssetPreloaderCache,
  useAssetPreloader,
} from './useAssetPreloader';

const mockPreload = vi.fn();

vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign(vi.fn(), {
    preload: (...args: unknown[]) => mockPreload(...args),
  }),
}));

describe('useAssetPreloader', () => {
  beforeEach(() => {
    resetAssetPreloaderCache();
    mockPreload.mockReset();
    vi.restoreAllMocks();
  });

  it('fetches and preloads unified Character GLB assets with Meshopt enabled', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      })
    );

    const { result } = renderHook(() => useAssetPreloader(true));

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    const total = ALL_MODEL_URLS.length;
    expect(total).toBe(1);
    expect(result.current.loadedCount).toBe(total);
    expect(result.current.totalCount).toBe(total);
    expect(result.current.progressPercent).toBe(100);
    expect(mockPreload).toHaveBeenCalledTimes(total);
    expect(mockPreload).toHaveBeenCalledWith(ALL_MODEL_URLS[0], false, true);
  });

  it('tracks streaming byte progress when ReadableStream and Content-Length are provided', async () => {
    const chunks = [new Uint8Array(50), new Uint8Array(50)];
    let index = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: (key: string) => (key === 'content-length' ? '100' : null) },
        body: {
          getReader: () => ({
            read: async () => {
              if (index < chunks.length) {
                return { done: false, value: chunks[index++] };
              }
              return { done: true, value: undefined };
            },
          }),
        },
      })
    );

    const { result } = renderHook(() => useAssetPreloader(true));

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });
    expect(result.current.progressPercent).toBe(100);
    expect(mockPreload).toHaveBeenCalledWith(ALL_MODEL_URLS[0], false, true);
  });

  it('reports an error when an asset download fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      })
    );

    const { result } = renderHook(() => useAssetPreloader(true));

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });
    expect(result.current.error).toContain('404');
  });
});
