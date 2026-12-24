import { useEffect, useSyncExternalStore } from 'react';
import type { AnimationClip, Object3D } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getAssetUrl, loadAssetManifest } from './assetManifest';
import { useAssetManifest } from './useAssetManifest';

/**
 * Model loading by LOGICAL key (never by path). GLBs use EXT_meshopt_compression.
 *
 * `useModel` never suspends and never throws: while loading, or when the manifest/key/file is
 * missing, it returns null and the caller renders a procedural placeholder. This guarantees the
 * game can always start, with or without any assets.
 */
export interface LoadedModel {
  scene: Object3D;
  animations: AnimationClip[];
}

interface CacheEntry {
  model: LoadedModel | null;
  promise: Promise<LoadedModel | null>;
}

const cache = new Map<string, CacheEntry>();
const listeners = new Set<() => void>();
let version = 0;
let loader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

function bump(): void {
  version += 1;
  listeners.forEach((l) => l());
}

async function fetchModel(key: string): Promise<LoadedModel | null> {
  await loadAssetManifest();
  const url = getAssetUrl(key);
  if (!url) return null;
  try {
    const gltf = await getLoader().loadAsync(url);
    return { scene: gltf.scene, animations: gltf.animations };
  } catch {
    return null;
  }
}

/** Starts (or reuses) loading for a key. Always resolves; null means "use the placeholder". */
export function loadModel(key: string): Promise<LoadedModel | null> {
  const existing = cache.get(key);
  if (existing) return existing.promise;
  const entry: CacheEntry = {
    model: null,
    promise: fetchModel(key).then((model) => {
      entry.model = model;
      bump();
      return model;
    }),
  };
  cache.set(key, entry);
  return entry.promise;
}

export function getLoadedModel(key: string): LoadedModel | null {
  return cache.get(key)?.model ?? null;
}

/** Preloads a set of logical keys. Resolves (never rejects) when done or after `timeoutMs`. */
export function preloadAssets(keys: readonly string[], timeoutMs = 8000): Promise<void> {
  const all = Promise.allSettled(keys.map((key) => loadModel(key))).then(() => undefined);
  const timeout = new Promise<void>((resolve) => {
    setTimeout(resolve, timeoutMs);
  });
  return Promise.race([all, timeout]);
}

/** Deep clone that keeps skeletons bound (use for skinned characters). */
export function cloneModelScene(model: LoadedModel): Object3D {
  return cloneSkinned(model.scene);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getVersion(): number {
  return version;
}

/** Suspense-safe hook: returns the loaded model for a logical key, or null (use placeholder). */
export function useModel(key: string | null): LoadedModel | null {
  useAssetManifest();
  useSyncExternalStore(subscribe, getVersion, getVersion);
  useEffect(() => {
    if (key) void loadModel(key);
  }, [key]);
  return key ? getLoadedModel(key) : null;
}

/** Test helper. */
export function resetModelCacheForTests(): void {
  cache.clear();
  version = 0;
}
