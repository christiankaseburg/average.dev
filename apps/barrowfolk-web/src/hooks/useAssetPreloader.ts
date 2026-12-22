import { useCallback, useEffect, useReducer } from 'react';
import { useGLTF } from '@react-three/drei';
import { BUILDABLE_DEFINITIONS } from '@average.dev/barrowfolk-shared';
import { ALL_MODEL_URLS } from '../components/arena/character/characterAssets';
import { PUBLISHED_MAP_MODEL_URLS } from '../components/arena/map/mapAssets';
import { NPC_REGISTRY } from '../components/arena/npc/npcAssets';

export const ALL_PRELOAD_ASSET_URLS: readonly string[] = Array.from(
  new Set([
    ...ALL_MODEL_URLS,
    ...BUILDABLE_DEFINITIONS.map((def) => def.modelUrl).filter(
      (url): url is string => Boolean(url)
    ),
    ...Object.values(NPC_REGISTRY)
      .map((def) => def.modelUrl)
      .filter((url): url is string => Boolean(url)),
    ...PUBLISHED_MAP_MODEL_URLS,
  ])
);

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
  | { type: 'PROGRESS'; loadedCount: number; totalCount: number; progressPercent: number }
  | { type: 'ALL_LOADED'; totalCount: number }
  | { type: 'FAILED'; error: string };

const ASSET_URLS: readonly string[] = ALL_PRELOAD_ASSET_URLS;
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
    case 'PROGRESS':
      return {
        ...state,
        status: 'loading',
        loadedCount: action.loadedCount,
        totalCount: action.totalCount,
        progressPercent: Math.max(0, Math.min(100, action.progressPercent)),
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

async function consumeResponseWithProgress(
  response: Response,
  onFraction: (fraction: number) => void
): Promise<void> {
  const rawLength = response.headers?.get('content-length');
  const totalBytes = rawLength ? Number(rawLength) : 0;
  const reader = response.body?.getReader?.();

  if (!reader || !Number.isFinite(totalBytes) || totalBytes <= 0) {
    await response.arrayBuffer();
    onFraction(1);
    return;
  }

  let receivedBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    receivedBytes += value.byteLength;
    onFraction(Math.min(1, receivedBytes / totalBytes));
  }
  onFraction(1);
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

    dispatch({
      type: 'PROGRESS',
      loadedCount: preloadedUrls.size,
      totalCount,
      progressPercent:
        totalCount > 0 ? Math.round((preloadedUrls.size / totalCount) * 100) : 100,
    });

    try {
      for (const url of ASSET_URLS) {
        if (signal.aborted) return;
        if (!preloadedUrls.has(url)) {
          const response = await fetch(url, { signal });
          if (!response.ok) {
            throw new Error(`Failed to preload ${url} (${response.status})`);
          }
          const completedBefore = preloadedUrls.size;
          await consumeResponseWithProgress(response, (fraction) => {
            if (signal.aborted) return;
            const pct = Math.round(((completedBefore + fraction) / totalCount) * 100);
            dispatch({
              type: 'PROGRESS',
              loadedCount: completedBefore,
              totalCount,
              progressPercent: pct,
            });
          });
          // Match useCharacterAssets cache key: (url, useDraco=false, useMeshopt=true).
          useGLTF.preload(url, false, true);
          preloadedUrls.add(url);
        }
        if (!signal.aborted) {
          dispatch({
            type: 'PROGRESS',
            loadedCount: preloadedUrls.size,
            totalCount,
            progressPercent:
              totalCount > 0 ? Math.round((preloadedUrls.size / totalCount) * 100) : 100,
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
