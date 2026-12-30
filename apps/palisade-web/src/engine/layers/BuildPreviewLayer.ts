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
  createAttackRangeRingMesh,
  resolveStructureAttackRange,
  type AttackRangeRingHandle,
} from './structureRangeRing';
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
const MAX_RETAINED_PER_VARIANT = 2;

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
  private readonly sharedTemplateGeos = new Map<string, THREE.BufferGeometry[]>();
  private readonly modelUnavailableKeys = new Set<string>();
  private readonly activeGroups: THREE.Group[] = [];
  private attackRangeRing: AttackRangeRingHandle | null = null;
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
    this.attackRangeRing = createAttackRangeRingMesh();
    root.add(this.attackRangeRing.group);
    scene.add(root);

    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      this.modelUnavailableKeys.clear();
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
    this.modelUnavailableKeys.clear();
    this.clearPools();
    this.attackRangeRing?.dispose();
    this.attackRangeRing = null;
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
      this.hideAll(true);
      return;
    }

    this.hideAll(false);
    const usedCounts = new Map<string, number>();

    for (const placement of preview.placements) {
      const def = placement.structure ?? preview.structure;
      const baseKey = placement.wallConnection
        ? formatWallVariantKey(def.id, placement.wallConnection)
        : def.id;
      const index = usedCounts.get(baseKey) ?? 0;
      usedCounts.set(baseKey, index + 1);

      const hasModelConfig = Boolean(def.assetKey || def.wallAssetKeys);
      const modelPoolKey = `${baseKey}:model`;
      const primPoolKey = `${baseKey}:prim`;
      let group: THREE.Group | null = null;

      if (hasModelConfig && !this.modelUnavailableKeys.has(baseKey)) {
        const cachedModel = this.variantPools.get(modelPoolKey)?.[index];
        if (cachedModel) {
          group = cachedModel;
        } else {
          const assembled = tryCreateStructureModelGroup(
            def,
            placement.wallConnection,
            this.instantiateAsset
          );
          if (assembled) {
            group = this.ensurePoolItem(
              modelPoolKey,
              index,
              def,
              placement.wallConnection,
              assembled
            );
            assembled.dispose();
          } else {
            this.modelUnavailableKeys.add(baseKey);
          }
        }
      }

      if (!group) {
        group = this.ensurePoolItem(
          primPoolKey,
          index,
          def,
          placement.wallConnection,
          null
        );
      }

      if (!group) {
        continue;
      }

      const color = resolvePreviewColor(placement);
      group.visible = true;
      group.position.set(placement.x, 0, placement.z);
      group.rotation.y = placement.wallConnection
        ? placement.wallConnection.visualRotationY
        : placement.rotationY;
      updateWireframeGroupColor(group, color);
      this.activeGroups.push(group);
    }

    if (this.attackRangeRing) {
      if (preview.placements.length === 1) {
        const single = preview.placements[0];
        const range = resolveStructureAttackRange(single.structure ?? preview.structure);
        if (range) {
          this.attackRangeRing.setRange(
            single.x,
            single.z,
            range.radiusMeters,
            single.isValid ? range.colorHex : INVALID_WIREFRAME_COLOR
          );
        } else {
          this.attackRangeRing.hide();
        }
      } else {
        this.attackRangeRing.hide();
      }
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
    this.reuseTemplateGeometries(poolKey, group);
    this.root.add(group);
    pool.push(group);
    return group;
  }

  private reuseTemplateGeometries(poolKey: string, group: THREE.Group): void {
    const meshes: THREE.Mesh[] = [];
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry) {
        meshes.push(obj);
      }
    });
    const existing = this.sharedTemplateGeos.get(poolKey);
    if (!existing) {
      const seen = new Set<THREE.BufferGeometry>();
      const templates: THREE.BufferGeometry[] = [];
      for (const mesh of meshes) {
        mesh.geometry.userData.palisadeSharedGeometry = true;
        if (!seen.has(mesh.geometry)) {
          seen.add(mesh.geometry);
          templates.push(mesh.geometry);
        }
      }
      this.sharedTemplateGeos.set(poolKey, templates);
      return;
    }
    if (existing.length === 0) {
      return;
    }
    const geoMap = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
    let idx = 0;
    for (const mesh of meshes) {
      let replacement = geoMap.get(mesh.geometry);
      if (!replacement) {
        const candidate = existing[idx % existing.length];
        idx += 1;
        replacement = candidate;
        geoMap.set(mesh.geometry, replacement);
        mesh.geometry.dispose();
      }
      mesh.geometry = replacement;
    }
  }

  private hideAll(trimExcess: boolean): void {
    for (const pool of this.variantPools.values()) {
      for (const group of pool) {
        group.visible = false;
      }
      if (trimExcess && pool.length > MAX_RETAINED_PER_VARIANT) {
        const removed = pool.splice(MAX_RETAINED_PER_VARIANT);
        for (const group of removed) {
          this.root?.remove(group);
          disposeObject3DResources(group);
        }
      }
    }
    this.activeGroups.length = 0;
    if (trimExcess) {
      this.attackRangeRing?.hide();
    }
  }

  private clearPools(): void {
    for (const pool of this.variantPools.values()) {
      for (const group of pool) {
        this.root?.remove(group);
        disposeObject3DResources(group);
      }
    }
    this.variantPools.clear();
    for (const geos of this.sharedTemplateGeos.values()) {
      for (const geo of geos) {
        geo.dispose();
      }
    }
    this.sharedTemplateGeos.clear();
    this.activeGroups.length = 0;
    this.attackRangeRing?.hide();
  }
}
