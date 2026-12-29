import type * as THREE from 'three';
import type { AssetBoundsMetadata, AssetCategory } from '@average.dev/palisade-shared';

export interface ManifestAssetEntry {
  key: string;
  category: AssetCategory;
  file: string;
  bytes: number;
  animations: string[];
  bounds?: AssetBoundsMetadata;
}

export interface AssetManifest {
  version: number;
  assets: Record<string, ManifestAssetEntry>;
}

export interface LoadedModelAsset {
  key: string;
  category: AssetCategory;
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  clipNames: string[];
  boundingBox: THREE.Box3;
  hasSkinnedMesh: boolean;
  bytes?: number;
}

export interface InstantiatedModelAsset {
  key: string;
  category: AssetCategory;
  root: THREE.Group;
  clips: THREE.AnimationClip[];
  clipNames: string[];
  boundingBox: THREE.Box3;
  bytes?: number;
  dispose: () => void;
}

export type AssetPreloadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface AssetPreloadSnapshot {
  status: AssetPreloadStatus;
  loadedCount: number;
  totalCount: number;
  progressPercent: number;
  currentAssetLabel: string;
  error: string | null;
}

export interface ParsedGlbResult {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>;

export type ParseGlbLike = (
  buffer: ArrayBuffer,
  resourcePath: string
) => Promise<ParsedGlbResult>;
