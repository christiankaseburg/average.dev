import * as THREE from 'three';
import {
  formatWallVariantKey,
  type StructureDefinition,
  type WallConnectionProfile,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type {
  BuildPreviewPlacement,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import {
  createWireframeFromObject,
  createWireframeStructureGroup,
  disposeObject3DResources,
  tryCreateStructureModelGroup,
  updateWireframeGroupColor,
} from './structureMeshFactory';

export const VALID_WIREFRAME_COLOR = '#3b82f6';
export const ANCHOR_WIREFRAME_COLOR = '#22c55e';
export const INVALID_WIREFRAME_COLOR = '#ef4444';

export interface BuildPreviewLayerOptions {
  instantiateAsset?: (key: string) => InstantiatedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
}

function resolvePreviewColor(placement: BuildPreviewPlacement): string {
  if (placement.status === 'existing_anchor') {
    return ANCHOR_WIREFRAME_COLOR;
  }
  return placement.isValid ? VALID_WIREFRAME_COLOR : INVALID_WIREFRAME_COLOR;
}

/**
 * Renders blue (valid), emerald (existing wall/corner anchor), or red (blocked) wireframe
 * build-mode previews on the snapped grid. Supports mixed-structure preview batches (e.g.,
 * Wood Tower corners + Wood Wall runs), GLB silhouettes when loaded, and per-variant pooling.
 */
export class BuildPreviewLayer implements SceneLayer {
  readonly id = 'build-preview';
  readonly subscribedStates = ['buildPreview'] as const;

  private readonly instantiateAsset: (key: string) => InstantiatedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly variantPools = new Map<string, THREE.Group[]>();
  private readonly activeGroups: THREE.Group[] = [];
  private unsubscribeAssets: (() => void) | null = null;
  private lastState: WorldRenderState | null = null;

  constructor(options: BuildPreviewLayerOptions = {}) {
    this.instantiateAsset =
      options.instantiateAsset ?? ((key) => assetManager.instantiateAsset(key));
    this.subscribeAssetChanges =
      options.subscribeAssetChanges ?? ((listener) => assetManager.subscribe(listener));
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'BuildPreviewLayer';
    this.root = root;
    scene.add(root);

    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      if (!this.root || !this.lastState?.buildPreview?.active) {
        return;
      }
      this.clearPools();
      this.applyPreview(this.lastState);
    });
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.lastState = state;
    if (!this.root) {
      return;
    }
    this.applyPreview(state);
  }

  getVisiblePreviewCount(): number {
    return this.activeGroups.length;
  }

  getPreviewGroupAt(index: number): THREE.Group | undefined {
    return this.activeGroups[index];
  }

  dispose(): void {
    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;
    this.clearPools();
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
    this.lastState = null;
  }

  private applyPreview(state: WorldRenderState): void {
    const preview = state.buildPreview;
    if (!preview || !preview.active || !preview.structure || preview.placements.length === 0) {
      this.hideAll();
      return;
    }

    this.hideAll();
    const usedCounts = new Map<string, number>();

    for (const placement of preview.placements) {
      const def = placement.structure ?? preview.structure;
      const baseKey = placement.wallConnection
        ? formatWallVariantKey(def.id, placement.wallConnection)
        : def.id;
      const hasModelConfig = Boolean(def.assetKey || def.wallAssetKeys);
      const assembled = hasModelConfig
        ? tryCreateStructureModelGroup(def, placement.wallConnection, this.instantiateAsset)
        : null;
      const poolKey = `${baseKey}:${assembled ? 'model' : 'prim'}`;
      const index = usedCounts.get(poolKey) ?? 0;
      usedCounts.set(poolKey, index + 1);

      const color = resolvePreviewColor(placement);
      const group = this.ensurePoolItem(
        poolKey,
        index,
        def,
        placement.wallConnection,
        assembled
      );
      assembled?.dispose();
      if (!group) {
        continue;
      }

      group.visible = true;
      group.position.set(placement.x, 0, placement.z);
      group.rotation.y = placement.wallConnection
        ? placement.wallConnection.visualRotationY
        : placement.rotationY;
      updateWireframeGroupColor(group, color);
      this.activeGroups.push(group);
    }
  }

  private ensurePoolItem(
    poolKey: string,
    index: number,
    def: StructureDefinition,
    wallConnection: WallConnectionProfile | undefined,
    assembled: ReturnType<typeof tryCreateStructureModelGroup>
  ): THREE.Group | null {
    let pool = this.variantPools.get(poolKey);
    if (!pool) {
      pool = [];
      this.variantPools.set(poolKey, pool);
    }
    if (pool[index]) {
      return pool[index];
    }
    if (!this.root) {
      return null;
    }

    const group = assembled
      ? createWireframeFromObject(
          assembled.group,
          VALID_WIREFRAME_COLOR,
          def.gridFootprint,
          `BuildPreview_${def.id}`
        )
      : createWireframeStructureGroup(def, VALID_WIREFRAME_COLOR, wallConnection);
    this.root.add(group);
    pool.push(group);
    return group;
  }

  private hideAll(): void {
    for (const pool of this.variantPools.values()) {
      for (const group of pool) {
        group.visible = false;
      }
    }
    this.activeGroups.length = 0;
  }

  private clearPools(): void {
    for (const pool of this.variantPools.values()) {
      for (const group of pool) {
        this.root?.remove(group);
        disposeObject3DResources(group);
      }
    }
    this.variantPools.clear();
    this.activeGroups.length = 0;
  }
}
