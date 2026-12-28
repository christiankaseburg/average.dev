import * as THREE from 'three';
import {
  getAssetDefinition,
  type ModelInstanceOverrides,
} from '@average.dev/palisade-shared';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyModelOverrides, disposeOwnedMaterials } from './modelOverrides';
import type {
  AssetManifest,
  AssetPreloadSnapshot,
  FetchLike,
  InstantiatedModelAsset,
  LoadedModelAsset,
  ParseGlbLike,
} from './AssetTypes';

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

export interface PalisadeAssetManagerOptions {
  basePath?: string;
  fetchImpl?: FetchLike;
  parseGlbImpl?: ParseGlbLike;
}

/**
 * Pure Three.js asset manager decoupled from React and Colyseus.
 * Handles manifest loading, streaming byte-progress preloading, Meshopt GLB parsing,
 * caching by logical asset key, and SkeletonUtils-safe cloning for characters/NPCs/items/structures.
 */
export class PalisadeAssetManager {
  private readonly basePath: string;
  private readonly fetchImpl: FetchLike;
  private readonly customParseGlb: ParseGlbLike | null;

  private loader: GLTFLoader | null = null;
  private manifest: AssetManifest | null = null;
  private manifestPromise: Promise<AssetManifest> | null = null;
  private preloadPromise: Promise<AssetPreloadSnapshot> | null = null;
  private preloadSignature = '';
  private readonly assetCache = new Map<string, LoadedModelAsset>();
  private readonly inFlightAssets = new Map<string, Promise<LoadedModelAsset>>();
  private readonly listeners = new Set<() => void>();
  private preloadSnapshot: AssetPreloadSnapshot = createInitialSnapshot();

  constructor(options: PalisadeAssetManagerOptions = {}) {
    this.basePath = resolveModelsBasePath(options.basePath ?? getEnvModelsBaseUrl());
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.customParseGlb = options.parseGlbImpl ?? null;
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
      return existing;
    }

    const promise = this.fetchAndCacheAsset(key, onProgress).finally(() => {
      this.inFlightAssets.delete(key);
    });
    this.inFlightAssets.set(key, promise);
    return promise;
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

    if (uniqueKeys.every((key) => this.assetCache.has(key))) {
      this.updateSnapshot({
        status: 'ready',
        loadedCount: totalCount,
        totalCount,
        progressPercent: 100,
        currentAssetLabel: '',
        error: null,
      });
      return this.preloadSnapshot;
    }

    const signature = uniqueKeys.join('|');
    if (this.preloadPromise && this.preloadSignature === signature) {
      return this.preloadPromise;
    }

    this.preloadSignature = signature;
    const run = this.executePreload(uniqueKeys).finally(() => {
      if (this.preloadSignature === signature) {
        this.preloadPromise = null;
      }
    });
    this.preloadPromise = run;
    return run;
  }

  async retryPreload(keys: readonly string[]): Promise<AssetPreloadSnapshot> {
    this.preloadPromise = null;
    this.preloadSignature = '';
    this.manifestPromise = null;
    return this.preload(keys);
  }

  /**
   * Creates an independent instance of a cached model asset.
   * Uses SkeletonUtils.clone so skinned rigs keep independent skeletons.
   * When `overrides` is supplied, matched materials are cloned and tinted
   * per instance without mutating the cached template.
   */
  instantiateAsset(
    key: string,
    overrides?: ModelInstanceOverrides
  ): InstantiatedModelAsset | null {
    const asset = this.assetCache.get(key);
    if (!asset) {
      return null;
    }

    const cloned = cloneSkinned(asset.scene);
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
        disposeOwnedMaterials(cloned);
        root.remove(cloned);
      },
    };
  }

  reset(): void {
    this.manifest = null;
    this.manifestPromise = null;
    this.preloadPromise = null;
    this.preloadSignature = '';
    this.assetCache.clear();
    this.inFlightAssets.clear();
    this.updateSnapshot(createInitialSnapshot());
  }

  private async executePreload(uniqueKeys: readonly string[]): Promise<AssetPreloadSnapshot> {
    const totalCount = uniqueKeys.length;
    let loadedCount = uniqueKeys.filter((key) => this.assetCache.has(key)).length;

    this.updateSnapshot({
      status: 'loading',
      loadedCount,
      totalCount,
      progressPercent: Math.round((loadedCount / totalCount) * 100),
      currentAssetLabel: '',
      error: null,
    });

    try {
      await this.loadManifest();

      for (const key of uniqueKeys) {
        if (this.assetCache.has(key)) {
          continue;
        }
        const label = resolveLabel(key);
        const completedBefore = loadedCount;

        this.updateSnapshot({
          status: 'loading',
          loadedCount: completedBefore,
          totalCount,
          progressPercent: Math.round((completedBefore / totalCount) * 100),
          currentAssetLabel: label,
          error: null,
        });

        await this.loadAsset(key, (fraction) => {
          const pct = Math.round(((completedBefore + fraction) / totalCount) * 100);
          this.updateSnapshot({
            status: 'loading',
            loadedCount: completedBefore,
            totalCount,
            progressPercent: Math.max(0, Math.min(100, pct)),
            currentAssetLabel: label,
            error: null,
          });
        });

        loadedCount += 1;
        this.updateSnapshot({
          status: 'loading',
          loadedCount,
          totalCount,
          progressPercent: Math.round((loadedCount / totalCount) * 100),
          currentAssetLabel: label,
          error: null,
        });
      }

      this.updateSnapshot({
        status: 'ready',
        loadedCount: totalCount,
        totalCount,
        progressPercent: 100,
        currentAssetLabel: '',
        error: null,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to load 3D game assets.';
      this.updateSnapshot({
        status: 'error',
        loadedCount,
        totalCount,
        progressPercent: Math.round((loadedCount / totalCount) * 100),
        currentAssetLabel: '',
        error: message,
      });
    }

    return this.preloadSnapshot;
  }

  private async fetchManifest(): Promise<AssetManifest> {
    const manifestUrl = `${this.basePath}manifest.json`;
    const response = await this.fetchImpl(manifestUrl);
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

    const assetUrl = `${this.basePath}${entry.file}`;
    const response = await this.fetchImpl(assetUrl);
    if (!response.ok) {
      throw new Error(`Failed to load asset "${key}" (${response.status})`);
    }

    const buffer = await readResponseWithProgress(response, (fraction) => {
      onProgress?.(fraction);
    });

    const resourcePath = assetUrl.slice(0, assetUrl.lastIndexOf('/') + 1);
    const parsed = await this.parseGlb(buffer, resourcePath);
    parsed.scene.updateMatrixWorld(true);
    const boundingBox = new THREE.Box3().setFromObject(parsed.scene);
    const asset: LoadedModelAsset = {
      key,
      category: entry.category,
      scene: parsed.scene,
      animations: parsed.animations,
      clipNames: parsed.animations.map((clip) => clip.name),
      boundingBox,
      bytes: entry.bytes,
    };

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
    const prev = this.preloadSnapshot;
    if (
      prev.status === next.status &&
      prev.loadedCount === next.loadedCount &&
      prev.totalCount === next.totalCount &&
      prev.progressPercent === next.progressPercent &&
      prev.currentAssetLabel === next.currentAssetLabel &&
      prev.error === next.error
    ) {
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

export const assetManager = new PalisadeAssetManager();
