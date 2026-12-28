import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { assetManager, type PalisadeAssetManager } from './AssetManager';
import type { AssetPreloadSnapshot } from './AssetTypes';

export interface UseAssetPreloaderResult extends AssetPreloadSnapshot {
  retry: () => void;
}

/**
 * Subscribes to PalisadeAssetManager preload progress and kicks off loading for `keys`
 * when `enabled` is true. Shared cache persists across route transitions.
 */
export function useAssetPreloader(
  keys: readonly string[],
  enabled = true,
  manager: PalisadeAssetManager = assetManager
): UseAssetPreloaderResult {
  const keysSignature = keys.join('|');
  const stableKeys = useMemo(
    () => (keysSignature.length > 0 ? keysSignature.split('|') : []),
    [keysSignature]
  );

  const subscribe = useCallback(
    (listener: () => void) => manager.subscribe(listener),
    [manager]
  );

  const getSnapshot = useCallback(
    (): AssetPreloadSnapshot => manager.getPreloadSnapshot(),
    [manager]
  );

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    void manager.preload(stableKeys);
  }, [enabled, manager, stableKeys]);

  const retry = useCallback(() => {
    void manager.retryPreload(stableKeys);
  }, [manager, stableKeys]);

  return {
    ...snapshot,
    retry,
  };
}
