import { useEffect, useSyncExternalStore } from 'react';
import {
  getManifestSnapshot,
  loadAssetManifest,
  subscribeManifest,
  type AssetManifest,
} from './assetManifest';

/** Loads the manifest once and re-renders consumers when it arrives. */
export function useAssetManifest(): AssetManifest | null {
  useEffect(() => {
    void loadAssetManifest();
  }, []);
  return useSyncExternalStore(subscribeManifest, getManifestSnapshot, getManifestSnapshot);
}
