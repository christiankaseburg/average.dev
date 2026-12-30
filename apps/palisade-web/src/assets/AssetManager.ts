import * as THREE from 'three';
import {
  getAssetDefinition,
  type ModelInstanceOverrides,
} from '@average.dev/palisade-shared';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { disposeObject3DResources } from '../engine/utils/threeUtils';
import { applyModelOverrides, disposeOwnedMaterials } from './modelOverrides';
import type {
  AssetManifest,
  AssetPreloadSnapshot,
  AssetPreloadStatus,
  FetchLike,
  InstantiatedModelAsset,
  LoadedModelAsset,
  ParseGlbLike,
} from './AssetTypes';

const PRELOAD_CONCURRENCY = 5;

export function resolveModelsBasePath(raw?: string): string {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return '/assets/models/';
  }
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

function getEnvModelsBaseUrl(): string | undefined {
  const meta = import.meta as ImportMeta & {
    env?: Record<string, string | undefined>;
  };
  return meta.env?.VITE_MODELS_BASE_URL;
}

async function readResponseWithProgress(
  response: Response,
  onFraction: (fraction: number) => void
): Promise<ArrayBuffer> {
  const rawLength = response.headers?.get('content-length');
  const totalBytes = rawLength ? Number(rawLength) : 0;

  // Check content-length before calling getReader() so response.body is never locked
  // when falling back to response.arrayBuffer().
  if (
    !Number.isFinite(totalBytes) ||
    totalBytes <= 0 ||
    !response.body ||
    typeof response.body.getReader !== 'function'
  ) {
    const buffer = await response.arrayBuffer();
    onFraction(1);
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let receivedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    receivedBytes += value.byteLength;
    onFraction(Math.min(1, receivedBytes / totalBytes));
  }

  const merged = new Uint8Array(receivedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onFraction(1);
  return merged.buffer;
}

const MATRIX_EPSILON = 1e-5;

function matricesMatch(a: THREE.Matrix4, b: THREE.Matrix4): boolean {
  for (let i = 0; i < 16; i += 1) {
    if (Math.abs(a.elements[i] - b.elements[i]) > MATRIX_EPSILON) {
      return false;
    }
  }
  return true;
}

function skeletonsMatch(a: THREE.Skeleton, b: THREE.Skeleton): boolean {
  if (a.bones.length !== b.bones.length || a.boneInverses.length !== b.boneInverses.length) {
    return false;
  }
  for (let i = 0; i < a.bones.length; i += 1) {
    if (a.bones[i] !== b.bones[i] || !matricesMatch(a.boneInverses[i], b.boneInverses[i])) {
      return false;
    }
  }
  return true;
}

function consolidateClonedSkeletons(root: THREE.Object3D): void {
  const canonicalSkeletons: THREE.Skeleton[] = [];
  const redundantSkeletons = new Set<THREE.Skeleton>();

  root.traverse((child) => {
    if (!(child instanceof THREE.SkinnedMesh) || !child.skeleton) {
      return;
    }
    const existing = canonicalSkeletons.find((candidate) =>
      skeletonsMatch(candidate, child.skeleton)
    );
    if (!existing) {
      canonicalSkeletons.push(child.skeleton);
      return;
    }
    if (existing !== child.skeleton) {
      redundantSkeletons.add(child.skeleton);
      child.bind(existing, child.bindMatrix);
    }
  });

  for (const redundant of redundantSkeletons) {
    if (!canonicalSkeletons.includes(redundant)) {
      redundant.dispose();
    }
  }
}

function disposeClonedSkeletons(root: THREE.Object3D): void {
  const toDispose = new Set<THREE.Skeleton>();
  root.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh && child.skeleton) {
      toDispose.add(child.skeleton);
    }
  });
  for (const skeleton of toDispose) {
    skeleton.dispose();
  }
}

function detectSkinnedMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((child) => {
    if (!found && child instanceof THREE.SkinnedMesh) {
      found = true;
    }
  });
  return found;
}

const GLB_MAGIC = 0x46546c67;
const GLB_CHUNK_JSON = 0x4e4f534a;
const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
] as const;

interface GlbImageHashes {
  byName: Map<string, string>;
  byIndex: string[];
}

function fnv1aHex(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16)}_${bytes.length}`;
}

function extractGlbImageHashes(buffer: ArrayBuffer): GlbImageHashes {
  const byName = new Map<string, string>();
  const byIndex: string[] = [];
  if (buffer.byteLength < 20) {
    return { byName, byIndex };
  }
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== GLB_MAGIC) {
    return { byName, byIndex };
  }
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== GLB_CHUNK_JSON || 20 + jsonLength > buffer.byteLength) {
    return { byName, byIndex };
  }
  const jsonBytes = new Uint8Array(buffer, 20, jsonLength);
  let gltf: {
    images?: Array<{ name?: string; bufferView?: number }>;
    bufferViews?: Array<{ byteOffset?: number; byteLength?: number }>;
  };
  try {
    gltf = JSON.parse(new TextDecoder().decode(jsonBytes)) as typeof gltf;
  } catch {
    return { byName, byIndex };
  }
  const binHeaderOffset = 20 + jsonLength;
  if (binHeaderOffset + 8 > buffer.byteLength) {
    return { byName, byIndex };
  }
  const binStart = binHeaderOffset + 8;
  const images = gltf.images ?? [];
  const bufferViews = gltf.bufferViews ?? [];
  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    if (img.bufferView === undefined) {
      byIndex.push('');
      continue;
    }
    const bv = bufferViews[img.bufferView];
    if (!bv || typeof bv.byteLength !== 'number') {
      byIndex.push('');
      continue;
    }
    const start = binStart + (bv.byteOffset ?? 0);
    if (start + bv.byteLength > buffer.byteLength) {
      byIndex.push('');
      continue;
    }
    const hash = fnv1aHex(new Uint8Array(buffer, start, bv.byteLength));
    byIndex.push(hash);
    const keyName = img.name || `Image_${i}`;
    byName.set(keyName, hash);
  }
  return { byName, byIndex };
}

function deduplicateParsedTextures(
  scene: THREE.Object3D,
  imageHashes: GlbImageHashes,
  cache: Map<string, THREE.Texture>
): void {
  if (imageHashes.byIndex.length === 0) {
    return;
  }
  const disposed = new Set<THREE.Texture>();
  const checkedMaterials = new Set<THREE.Material>();
  let unnamedFallbackIndex = 0;

  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!mat || checkedMaterials.has(mat)) {
        continue;
      }
      checkedMaterials.add(mat);
      const record = mat as unknown as Record<string, THREE.Texture | null | undefined>;
      for (const slot of TEXTURE_SLOTS) {
        const tex = record[slot];
        if (!tex) {
          continue;
        }
        let hash: string | undefined;
        if (tex.name) {
          hash = imageHashes.byName.get(tex.name);
        } else if (imageHashes.byIndex.length === 1) {
          hash = imageHashes.byIndex[0] || undefined;
        } else {
          const udIndex =
            typeof tex.userData?.gltfImageIndex === 'number'
              ? tex.userData.gltfImageIndex
              : unnamedFallbackIndex;
          hash = imageHashes.byIndex[udIndex] || undefined;
          unnamedFallbackIndex += 1;
        }
        if (!hash) {
          continue;
        }
        const cacheKey = `${hash}|${tex.colorSpace}|${tex.wrapS}|${tex.wrapT}|${tex.flipY}`;
        const existing = cache.get(cacheKey);
        if (existing && existing !== tex) {
          record[slot] = existing;
          disposed.add(tex);
        } else if (!existing) {
          cache.set(cacheKey, tex);
        }
      }
    }
  });

  for (const tex of disposed) {
    tex.dispose();
  }
}

function resolveLabel(key: string): string {
  return getAssetDefinition(key)?.label ?? key;
}

function createInitialSnapshot(): AssetPreloadSnapshot {
  return {
    status: 'idle',
    loadedCount: 0,
    totalCount: 0,
    progressPercent: 0,
    currentAssetLabel: '',
    error: null,
  };
}

function snapshotsEqual(a: AssetPreloadSnapshot, b: AssetPreloadSnapshot): boolean {
  return (
    a.status === b.status &&
    a.loadedCount === b.loadedCount &&
    a.totalCount === b.totalCount &&
    a.progressPercent === b.progressPercent &&
    a.currentAssetLabel === b.currentAssetLabel &&
    a.error === b.error
  );
}

interface InFlightAssetEntry {
  promise: Promise<LoadedModelAsset>;
  progressListeners: Set<(fraction: number) => void>;
}

export interface AssetManagerOptions {
  basePath?: string;
  fetchImpl?: FetchLike;
  parseGlbImpl?: ParseGlbLike;
  preloadConcurrency?: number;
}

/**
 * Pure Three.js asset manager decoupled from React and Colyseus.
 * Handles manifest loading, bounded-parallel streaming byte-progress preloading,
 * scoped progress snapshots, Meshopt GLB parsing, caching by logical asset key,
 * and fast cloning for non-skinned static meshes vs SkeletonUtils for skinned rigs.
 */
export class AssetManager {
  private readonly basePath: string;
  private readonly fetchImpl: FetchLike;
  private readonly customParseGlb: ParseGlbLike | null;
  private readonly preloadConcurrency: number;

  private loader: GLTFLoader | null = null;
  private manifest: AssetManifest | null = null;
  private manifestPromise: Promise<AssetManifest> | null = null;
  private readonly activePreloads = new Map<string, Promise<AssetPreloadSnapshot>>();
  private readonly assetCache = new Map<string, LoadedModelAsset>();
  private readonly sharedTextureCache = new Map<string, THREE.Texture>();
  private readonly inFlightAssets = new Map<string, InFlightAssetEntry>();
  private readonly keyProgress = new Map<string, number>();
  private readonly keyErrors = new Map<string, string>();
  private readonly startedScopes = new Set<string>();
  private readonly scopedSnapshots = new Map<string, AssetPreloadSnapshot>();
  private readonly listeners = new Set<() => void>();
  private preloadSnapshot: AssetPreloadSnapshot = createInitialSnapshot();

  constructor(options: AssetManagerOptions = {}) {
    this.basePath = resolveModelsBasePath(options.basePath ?? getEnvModelsBaseUrl());
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.customParseGlb = options.parseGlbImpl ?? null;
    this.preloadConcurrency = Math.max(
      1,
      Math.floor(options.preloadConcurrency ?? PRELOAD_CONCURRENCY)
    );
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getPreloadSnapshot(): AssetPreloadSnapshot {
    return this.preloadSnapshot;
  }

  /**
   * Returns a referentially stable snapshot scoped strictly to `keys` so concurrent
   * preloaders on different views never clobber each other's loading UI.
   */
  getScopedPreloadSnapshot(keys: readonly string[]): AssetPreloadSnapshot {
    const uniqueKeys = Array.from(new Set(keys));
    const scopeKey = uniqueKeys.join('|');
    const totalCount = uniqueKeys.length;

    let next: AssetPreloadSnapshot;
    if (totalCount === 0) {
      next = {
        status: 'ready',
        loadedCount: 0,
        totalCount: 0,
        progressPercent: 100,
        currentAssetLabel: '',
        error: null,
      };
    } else {
      let loadedCount = 0;
      let progressSum = 0;
      let firstError: string | null = null;
      let currentLabel = '';
      let anyInFlight = false;

      for (const key of uniqueKeys) {
        if (this.assetCache.has(key)) {
          loadedCount += 1;
          progressSum += 1;
          continue;
        }
        if (!firstError && this.keyErrors.has(key)) {
          firstError = this.keyErrors.get(key) ?? null;
        }
        if (this.inFlightAssets.has(key)) {
          anyInFlight = true;
          if (!currentLabel) {
            currentLabel = resolveLabel(key);
          }
        }
        progressSum += this.keyProgress.get(key) ?? 0;
      }

      const progressPercent = Math.max(
        0,
        Math.min(100, Math.round((progressSum / totalCount) * 100))
      );
      let status: AssetPreloadStatus = 'idle';
      if (loadedCount === totalCount) {
        status = 'ready';
      } else if (firstError && !anyInFlight && !this.activePreloads.has(scopeKey)) {
        status = 'error';
      } else if (
        anyInFlight ||
        this.activePreloads.has(scopeKey) ||
        this.startedScopes.has(scopeKey)
      ) {
        status = 'loading';
      }

      next = {
        status,
        loadedCount,
        totalCount,
        progressPercent: status === 'ready' ? 100 : progressPercent,
        currentAssetLabel: status === 'loading' ? currentLabel : '',
        error: status === 'error' ? firstError : null,
      };
    }

    const prev = this.scopedSnapshots.get(scopeKey);
    if (prev && snapshotsEqual(prev, next)) {
      return prev;
    }
    this.scopedSnapshots.set(scopeKey, next);
    return next;
  }

  getLoadedAsset(key: string): LoadedModelAsset | null {
    return this.assetCache.get(key) ?? null;
  }

  hasAsset(key: string): boolean {
    return this.assetCache.has(key);
  }

  async loadManifest(): Promise<AssetManifest> {
    if (this.manifest) {
      return this.manifest;
    }
    if (!this.manifestPromise) {
      this.manifestPromise = this.fetchManifest().catch((err: unknown) => {
        this.manifestPromise = null;
        throw err;
      });
    }
    return this.manifestPromise;
  }

  async loadAsset(
    key: string,
    onProgress?: (fraction: number) => void
  ): Promise<LoadedModelAsset> {
    const cached = this.assetCache.get(key);
    if (cached) {
      onProgress?.(1);
      return cached;
    }

    const existing = this.inFlightAssets.get(key);
    if (existing) {
      if (onProgress) {
        existing.progressListeners.add(onProgress);
        const currentFraction = this.keyProgress.get(key);
        if (currentFraction !== undefined && currentFraction > 0) {
          onProgress(currentFraction);
        }
      }
      return existing.promise;
    }

    const progressListeners = new Set<(fraction: number) => void>();
    if (onProgress) {
      progressListeners.add(onProgress);
    }

    const entry: InFlightAssetEntry = {
      progressListeners,
      promise: this.fetchAndCacheAsset(key, (fraction) => {
        this.keyProgress.set(key, fraction);
        for (const listener of entry.progressListeners) {
          listener(fraction);
        }
      }).finally(() => {
        this.inFlightAssets.delete(key);
        entry.progressListeners.clear();
      }),
    };
    this.inFlightAssets.set(key, entry);
    return entry.promise;
  }

  async preload(keys: readonly string[]): Promise<AssetPreloadSnapshot> {
    const uniqueKeys = Array.from(new Set(keys));
    const totalCount = uniqueKeys.length;
    if (totalCount === 0) {
      this.updateSnapshot({
        status: 'ready',
        loadedCount: 0,
        totalCount: 0,
        progressPercent: 100,
        currentAssetLabel: '',
        error: null,
      });
      return this.preloadSnapshot;
    }

    const signature = uniqueKeys.join('|');
    if (uniqueKeys.every((key) => this.assetCache.has(key))) {
      const ready = this.getScopedPreloadSnapshot(uniqueKeys);
      this.updateSnapshot(ready);
      return ready;
    }

    const existing = this.activePreloads.get(signature);
    if (existing) {
      return existing;
    }

    const run = this.executePreload(uniqueKeys, signature);
    this.activePreloads.set(signature, run);
    return run;
  }

  async retryPreload(keys: readonly string[]): Promise<AssetPreloadSnapshot> {
    const uniqueKeys = Array.from(new Set(keys));
    const signature = uniqueKeys.join('|');
    this.activePreloads.delete(signature);
    this.manifestPromise = null;
    for (const key of uniqueKeys) {
      this.keyErrors.delete(key);
      if (!this.assetCache.has(key)) {
        this.keyProgress.delete(key);
      }
    }
    return this.preload(uniqueKeys);
  }

  /**
   * Creates an independent instance of a cached model asset.
   * Uses SkeletonUtils.clone only when the asset contains a SkinnedMesh; static
   * rigid meshes use the much faster native Object3D.clone(true).
   */
  instantiateAsset(
    key: string,
    overrides?: ModelInstanceOverrides
  ): InstantiatedModelAsset | null {
    const asset = this.assetCache.get(key);
    if (!asset) {
      return null;
    }

    const cloned = asset.hasSkinnedMesh
      ? cloneSkinned(asset.scene)
      : asset.scene.clone(true);
    if (asset.hasSkinnedMesh) {
      consolidateClonedSkeletons(cloned);
    }
    cloned.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    if (overrides) {
      applyModelOverrides(cloned, overrides);
    }

    const root = new THREE.Group();
    root.name = `AssetInstance_${key}`;
    root.add(cloned);

    return {
      key: asset.key,
      category: asset.category,
      root,
      clips: asset.animations,
      clipNames: asset.clipNames,
      boundingBox: asset.boundingBox.clone(),
      bytes: asset.bytes,
      dispose: () => {
        if (asset.hasSkinnedMesh) {
          disposeClonedSkeletons(cloned);
        }
        disposeOwnedMaterials(cloned);
        root.remove(cloned);
      },
    };
  }

  reset(): void {
    for (const asset of this.assetCache.values()) {
      disposeObject3DResources(asset.scene);
      if (asset.hasSkinnedMesh) {
        asset.scene.traverse((obj) => {
          if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
            obj.skeleton.dispose();
          }
        });
      }
    }
    for (const texture of this.sharedTextureCache.values()) {
      texture.dispose();
    }
    this.manifest = null;
    this.manifestPromise = null;
    this.activePreloads.clear();
    this.assetCache.clear();
    this.sharedTextureCache.clear();
    this.inFlightAssets.clear();
    this.keyProgress.clear();
    this.keyErrors.clear();
    this.startedScopes.clear();
    this.scopedSnapshots.clear();
    this.updateSnapshot(createInitialSnapshot());
  }

  private async executePreload(
    uniqueKeys: readonly string[],
    signature: string
  ): Promise<AssetPreloadSnapshot> {
    const totalCount = uniqueKeys.length;
    const toLoad: string[] = [];
    for (const key of uniqueKeys) {
      if (!this.assetCache.has(key)) {
        this.keyErrors.delete(key);
        toLoad.push(key);
      }
    }

    this.startedScopes.add(signature);
    this.updateSnapshot(this.getScopedPreloadSnapshot(uniqueKeys));

    try {
      await this.loadManifest();

      let cursor = 0;
      let firstError: unknown = null;

      const worker = async (): Promise<void> => {
        while (cursor < toLoad.length && firstError === null) {
          const idx = cursor;
          cursor += 1;
          const key = toLoad[idx];
          if (this.assetCache.has(key)) {
            continue;
          }
          try {
            this.updateSnapshot(this.getScopedPreloadSnapshot(uniqueKeys));
            await this.loadAsset(key, () => {
              this.updateSnapshot(this.getScopedPreloadSnapshot(uniqueKeys));
            });
            this.updateSnapshot(this.getScopedPreloadSnapshot(uniqueKeys));
          } catch (err: unknown) {
            const msg =
              err instanceof Error ? err.message : 'Unable to load 3D game assets.';
            this.keyErrors.set(key, msg);
            if (firstError === null) {
              firstError = err;
            }
          }
        }
      };

      const workerCount = Math.min(this.preloadConcurrency, toLoad.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      if (firstError !== null) {
        const message =
          firstError instanceof Error
            ? firstError.message
            : 'Unable to load 3D game assets.';
        this.updateSnapshot({
          status: 'error',
          loadedCount: uniqueKeys.filter((k) => this.assetCache.has(k)).length,
          totalCount,
          progressPercent: this.getScopedPreloadSnapshot(uniqueKeys).progressPercent,
          currentAssetLabel: '',
          error: message,
        });
      } else {
        this.updateSnapshot({
          status: 'ready',
          loadedCount: totalCount,
          totalCount,
          progressPercent: 100,
          currentAssetLabel: '',
          error: null,
        });
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to load 3D game assets.';
      for (const key of toLoad) {
        if (!this.assetCache.has(key)) {
          this.keyErrors.set(key, message);
        }
      }
      this.updateSnapshot({
        status: 'error',
        loadedCount: uniqueKeys.filter((k) => this.assetCache.has(k)).length,
        totalCount,
        progressPercent: this.getScopedPreloadSnapshot(uniqueKeys).progressPercent,
        currentAssetLabel: '',
        error: message,
      });
    } finally {
      this.activePreloads.delete(signature);
      this.startedScopes.delete(signature);
    }

    const finalSnapshot = this.getScopedPreloadSnapshot(uniqueKeys);
    this.notify();
    return finalSnapshot;
  }

  private async fetchManifest(): Promise<AssetManifest> {
    const manifestUrl = `${this.basePath}manifest.json`;
    const response = await this.fetchImpl(manifestUrl, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`Failed to load asset manifest (${response.status})`);
    }
    const parsed = (await response.json()) as AssetManifest;
    this.manifest = parsed;
    return parsed;
  }

  private async fetchAndCacheAsset(
    key: string,
    onProgress?: (fraction: number) => void
  ): Promise<LoadedModelAsset> {
    const manifest = await this.loadManifest();
    const entry = manifest.assets[key];
    if (!entry) {
      throw new Error(`Asset "${key}" is missing from asset manifest.`);
    }

    const rawAssetUrl = `${this.basePath}${entry.file}`;
    const cacheTag = entry.bytes && entry.bytes > 0 ? `?v=${entry.bytes}` : '';
    const response = await this.fetchImpl(`${rawAssetUrl}${cacheTag}`);
    if (!response.ok) {
      throw new Error(`Failed to load asset "${key}" (${response.status})`);
    }

    const buffer = await readResponseWithProgress(response, (fraction) => {
      onProgress?.(fraction);
    });

    const resourcePath = rawAssetUrl.slice(0, rawAssetUrl.lastIndexOf('/') + 1);
    const parsed = await this.parseGlb(buffer, resourcePath);
    deduplicateParsedTextures(
      parsed.scene,
      extractGlbImageHashes(buffer),
      this.sharedTextureCache
    );
    parsed.scene.updateMatrixWorld(true);
    const boundingBox = new THREE.Box3().setFromObject(parsed.scene);
    const asset: LoadedModelAsset = {
      key,
      category: entry.category,
      scene: parsed.scene,
      animations: parsed.animations,
      clipNames: parsed.animations.map((clip) => clip.name),
      boundingBox,
      hasSkinnedMesh: detectSkinnedMesh(parsed.scene),
      bytes: entry.bytes,
    };

    this.keyProgress.set(key, 1);
    this.keyErrors.delete(key);
    this.assetCache.set(key, asset);
    this.notify();
    return asset;
  }

  private async parseGlb(
    buffer: ArrayBuffer,
    resourcePath: string
  ): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
    if (this.customParseGlb) {
      return this.customParseGlb(buffer, resourcePath);
    }

    if (!this.loader) {
      this.loader = new GLTFLoader();
      this.loader.setMeshoptDecoder(MeshoptDecoder);
    }
    const maybeReady = (MeshoptDecoder as { ready?: Promise<void> }).ready;
    if (maybeReady) {
      await maybeReady;
    }

    const gltf = await this.loader.parseAsync(buffer, resourcePath);
    return {
      scene: gltf.scene,
      animations: gltf.animations,
    };
  }

  private updateSnapshot(next: AssetPreloadSnapshot): void {
    if (snapshotsEqual(this.preloadSnapshot, next)) {
      return;
    }
    this.preloadSnapshot = next;
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const assetManager = new AssetManager();
