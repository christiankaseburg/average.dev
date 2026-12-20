import { useCallback, useEffect, useReducer } from 'react';
import { useGLTF } from '@react-three/drei';
import { ALL_MODEL_URLS } from '../components/arena/character/characterAssets';

export type AssetPreloadStatus = 'loading' | 'ready' | 'error';

export interface AssetPreloadState {
  status: AssetPreloadStatus;
  loadedCount: number;
  totalCount: number;
  progressPercent: number;
  error: string | null;
}

type AssetPreloadAction =
  | { type: 'RESET'; totalCount: number }
  | { type: 'ASSET_LOADED'; loadedCount: number; totalCount: number }
  | { type: 'ALL_LOADED'; totalCount: number }
  | { type: 'FAILED'; error: string };

const ASSET_URLS: readonly string[] = ALL_MODEL_URLS;
const preloadedUrls = new Set<string>();

function areAllUrlsCached(): boolean {
  return ASSET_URLS.every((url) => preloadedUrls.has(url));
}

function getInitialState(): AssetPreloadState {
  const totalCount = ASSET_URLS.length;
  if (areAllUrlsCached()) {
    return {
      status: 'ready',
      loadedCount: totalCount,
      totalCount,
      progressPercent: 100,
      error: null,
    };
  }
  return {
    status: 'loading',
    loadedCount: preloadedUrls.size,
    totalCount,
    progressPercent:
      totalCount > 0 ? Math.round((preloadedUrls.size / totalCount) * 100) : 100,
    error: null,
  };
}

function reducer(
  state: AssetPreloadState,
  action: AssetPreloadAction
): AssetPreloadState {
  switch (action.type) {
    case 'RESET':
      return {
        status: 'loading',
        loadedCount: 0,
        totalCount: action.totalCount,
        progressPercent: 0,
        error: null,
      };
    case 'ASSET_LOADED':
      return {
        ...state,
        status: 'loading',
        loadedCount: action.loadedCount,
        totalCount: action.totalCount,
        progressPercent:
          action.totalCount > 0
            ? Math.round((action.loadedCount / action.totalCount) * 100)
            : 100,
      };
    case 'ALL_LOADED':
      return {
        status: 'ready',
        loadedCount: action.totalCount,
        totalCount: action.totalCount,
        progressPercent: 100,
        error: null,
      };
    case 'FAILED':
      return {
        ...state,
        status: 'error',
        error: action.error,
      };
    default:
      return state;
  }
}

export function resetAssetPreloaderCache(): void {
  preloadedUrls.clear();
}

export interface UseAssetPreloaderResult extends AssetPreloadState {
  retry: () => void;
}

export function useAssetPreloader(enabled: boolean): UseAssetPreloaderResult {
  const [state, dispatch] = useReducer(reducer, undefined, getInitialState);

  const runPreload = useCallback(async (signal: AbortSignal) => {
    const totalCount = ASSET_URLS.length;

    if (areAllUrlsCached()) {
      dispatch({ type: 'ALL_LOADED', totalCount });
      return;
    }

    dispatch({ type: 'ASSET_LOADED', loadedCount: preloadedUrls.size, totalCount });

    try {
      for (const url of ASSET_URLS) {
        if (signal.aborted) return;
        if (!preloadedUrls.has(url)) {
          const response = await fetch(url, { signal });
          if (!response.ok) {
            throw new Error(`Failed to preload ${url} (${response.status})`);
          }
          await response.arrayBuffer();
          useGLTF.preload(url);
          preloadedUrls.add(url);
        }
        if (!signal.aborted) {
          dispatch({
            type: 'ASSET_LOADED',
            loadedCount: preloadedUrls.size,
            totalCount,
          });
        }
      }

      if (!signal.aborted) {
        dispatch({ type: 'ALL_LOADED', totalCount });
      }
    } catch (err: unknown) {
      if (signal.aborted) return;
      const message =
        err instanceof Error ? err.message : 'Unable to preload game assets.';
      dispatch({ type: 'FAILED', error: message });
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void runPreload(controller.signal);
    return () => controller.abort();
  }, [enabled, runPreload]);

  const retry = useCallback(() => {
    dispatch({ type: 'RESET', totalCount: ASSET_URLS.length });
    const controller = new AbortController();
    void runPreload(controller.signal);
  }, [runPreload]);

  return { ...state, retry };
}
