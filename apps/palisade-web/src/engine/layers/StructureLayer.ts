import * as THREE from 'three';
import {
  computeAllWallConnectionProfiles,
  formatWallVariantKey,
  getStructureDefinition,
  type StructureDefinitionResolver,
  type StructureSnapshot,
  type WallConnectionProfile,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type { EngineEvent } from '../core/EngineActions';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import {
  StructureMeshResourceCache,
  createHighlightOutline,
  tryCreateStructureModelGroup,
  type StructureHighlightState,
} from './structureMeshFactory';

export interface StructureLayerOptions {
  resolveDefinition?: StructureDefinitionResolver;
  instantiateAsset?: (key: string) => InstantiatedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
}

interface StructureEntry {
  group: THREE.Group;
  structureId: string;
  variantKey: string;
  renderKind: 'model' | 'primitive';
  highlightOutline: THREE.LineSegments | null;
  disposeModel: (() => void) | null;
  doorLeft: THREE.Object3D | null;
  doorRight: THREE.Object3D | null;
  currentDoorAngle: number;
  targetDoorAngle: number;
  hitFlashSeconds: number;
}

const GATE_OPEN_ANGLE_RAD = 1.48;
const GATE_SWING_SPEED_RAD = 6.5;
const STRUCTURE_HIT_FLASH_SECONDS = 0.16;

/**
 * Renders placed structures grounded at Y = 0 and diffs `WorldRenderState.structures` by ID.
 * Uses GLB models via AssetManager when loaded (including modular AoE wall kits), falls back
 * gracefully to cached procedural BoxGeometries, auto-upgrades when assets arrive, supports
 * hover/selection highlights, and provides raycast picking without idle RAF overhead.
 */
export class StructureLayer implements SceneLayer {
  readonly id = 'structures';
  readonly subscribedStates = [
    'structures',
    'selectedStructureId',
    'hoveredStructureId',
  ] as const;
  readonly subscribedEvents = ['evt:structure:hit', 'evt:structure:destroyed'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly resolveDefinition: StructureDefinitionResolver;
  private readonly instantiateAsset: (key: string) => InstantiatedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;
  private readonly meshCache = new StructureMeshResourceCache();
  private readonly entries = new Map<string, StructureEntry>();
  private readonly highlightedIds = new Set<string>();
  private unsubscribeAssets: (() => void) | null = null;
  private lastStructures: readonly StructureSnapshot[] = [];
  private lastSelectedId: string | null = null;
  private lastHoveredId: string | null = null;

  constructor(
    optionsOrResolver:
      | StructureDefinitionResolver
      | StructureLayerOptions = getStructureDefinition
  ) {
    if (typeof optionsOrResolver === 'function') {
      this.resolveDefinition = optionsOrResolver;
      this.instantiateAsset = (key) => assetManager.instantiateAsset(key);
      this.subscribeAssetChanges = (listener) => assetManager.subscribe(listener);
    } else {
      this.resolveDefinition = optionsOrResolver.resolveDefinition ?? getStructureDefinition;
      this.instantiateAsset =
        optionsOrResolver.instantiateAsset ?? ((key) => assetManager.instantiateAsset(key));
      this.subscribeAssetChanges =
        optionsOrResolver.subscribeAssetChanges ??
        ((listener) => assetManager.subscribe(listener));
    }
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'StructureLayer';
    this.root = root;
    scene.add(root);

    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      if (this.root && this.lastStructures.length > 0) {
        this.syncAllStructures(this.lastStructures);
        this.syncHighlights(this.lastSelectedId, this.lastHoveredId);
      }
    });
  }

  onStateChange(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    if (changed.has('structures')) {
      this.lastStructures = state.structures ?? [];
      this.syncAllStructures(this.lastStructures);
    }

    if (
      changed.has('structures') ||
      changed.has('selectedStructureId') ||
      changed.has('hoveredStructureId')
    ) {
      this.lastSelectedId = state.selectedStructureId ?? null;
      this.lastHoveredId = state.hoveredStructureId ?? null;
      this.syncHighlights(this.lastSelectedId, this.lastHoveredId);
    }
  }

  onEvent(event: EngineEvent): void {
    if (event.type !== 'evt:structure:hit') {
      return;
    }
    const entry = this.entries.get(event.payload.structureId);
    if (!entry) {
      return;
    }
    entry.hitFlashSeconds = STRUCTURE_HIT_FLASH_SECONDS;
    this.setEntryHighlight(entry, 'hovered');
  }

  onTick(dtSeconds: number): void {
    if (dtSeconds <= 0) {
      return;
    }
    for (const [id, entry] of this.entries) {
      if (entry.doorLeft || entry.doorRight) {
        const diff = entry.targetDoorAngle - entry.currentDoorAngle;
        if (Math.abs(diff) > 0.002) {
          const step = Math.min(Math.abs(diff), GATE_SWING_SPEED_RAD * dtSeconds);
          entry.currentDoorAngle += Math.sign(diff) * step;
          if (entry.doorLeft) {
            entry.doorLeft.rotation.y = -entry.currentDoorAngle;
          }
          if (entry.doorRight) {
            entry.doorRight.rotation.y = entry.currentDoorAngle;
          }
        } else if (entry.currentDoorAngle !== entry.targetDoorAngle) {
          entry.currentDoorAngle = entry.targetDoorAngle;
          if (entry.doorLeft) {
            entry.doorLeft.rotation.y = -entry.currentDoorAngle;
          }
          if (entry.doorRight) {
            entry.doorRight.rotation.y = entry.currentDoorAngle;
          }
        }
      }

      if (entry.hitFlashSeconds > 0) {
        entry.hitFlashSeconds = Math.max(0, entry.hitFlashSeconds - dtSeconds);
        if (entry.hitFlashSeconds === 0) {
          const state: StructureHighlightState =
            id === this.lastSelectedId
              ? 'selected'
              : id === this.lastHoveredId
                ? 'hovered'
                : 'none';
          this.setEntryHighlight(entry, state);
        }
      }
    }
  }

  pickStructure(raycaster: THREE.Raycaster): string | null {
    if (!this.root || this.root.children.length === 0) {
      return null;
    }

    const hits = raycaster.intersectObjects(this.root.children, true);
    for (const hit of hits) {
      if (!(hit.object instanceof THREE.Mesh)) {
        continue;
      }
      const id = this.resolveInstanceId(hit.object);
      if (id) {
        return id;
      }
    }
    return null;
  }

  getStructureCount(): number {
    return this.entries.size;
  }

  getEntryRenderKind(id: string): 'model' | 'primitive' | null {
    return this.entries.get(id)?.renderKind ?? null;
  }

  dispose(): void {
    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;

    for (const [id, entry] of this.entries) {
      this.removeEntry(id, entry);
    }
    this.highlightedIds.clear();
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.meshCache.dispose();
    this.root = null;
    this.scene = null;
  }

  private resolveInstanceId(object: THREE.Object3D): string | null {
    let current: THREE.Object3D | null = object;
    while (current && current !== this.root) {
      const candidate: unknown = current.userData.structureInstanceId;
      if (typeof candidate === 'string' && candidate.length > 0) {
        return candidate;
      }
      current = current.parent;
    }
    return null;
  }

  private syncAllStructures(structures: readonly StructureSnapshot[]): void {
    const activeIds = new Set<string>();
    const wallProfiles = computeAllWallConnectionProfiles(
      structures,
      this.resolveDefinition
    );

    for (const structure of structures) {
      activeIds.add(structure.id);
      this.syncStructure(structure, wallProfiles.get(structure.id));
    }

    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.removeEntry(id, entry);
      }
    }
  }

  private setEntryHighlight(entry: StructureEntry, state: StructureHighlightState): void {
    if (entry.renderKind === 'model' && entry.highlightOutline) {
      entry.highlightOutline.visible = state !== 'none';
      entry.highlightOutline.material = this.meshCache.getEdgeMaterial(state);
      return;
    }
    this.meshCache.setHighlightState(entry.group, state);
  }

  private syncHighlights(selectedId: string | null, hoveredId: string | null): void {
    for (const prevId of this.highlightedIds) {
      const entry = this.entries.get(prevId);
      if (entry) {
        this.setEntryHighlight(entry, 'none');
      }
    }
    this.highlightedIds.clear();

    if (hoveredId && hoveredId !== selectedId) {
      const hovered = this.entries.get(hoveredId);
      if (hovered) {
        this.setEntryHighlight(hovered, 'hovered');
        this.highlightedIds.add(hoveredId);
      }
    }

    if (selectedId) {
      const selected = this.entries.get(selectedId);
      if (selected) {
        this.setEntryHighlight(selected, 'selected');
        this.highlightedIds.add(selectedId);
      }
    }
  }

  private syncStructure(
    structure: StructureSnapshot,
    wallProfile?: WallConnectionProfile
  ): void {
    if (!this.root) {
      return;
    }

    const def = this.resolveDefinition(structure.structureId);
    if (!def) {
      const stale = this.entries.get(structure.id);
      if (stale) {
        this.removeEntry(structure.id, stale);
      }
      return;
    }

    const nextVariantKey = wallProfile
      ? formatWallVariantKey(structure.structureId, wallProfile)
      : structure.structureId;
    const visualRotationY = wallProfile
      ? wallProfile.visualRotationY
      : structure.rotationY;

    const existing = this.entries.get(structure.id);
    const hasModelConfig = Boolean(def.assetKey || def.wallAssetKeys);
    const shouldAttemptUpgrade =
      existing?.renderKind === 'primitive' && hasModelConfig;
    const targetDoorAngle =
      def.interaction && structure.interactionState === 'open'
        ? GATE_OPEN_ANGLE_RAD
        : 0;

    if (
      existing &&
      existing.structureId === structure.structureId &&
      existing.variantKey === nextVariantKey &&
      !shouldAttemptUpgrade
    ) {
      existing.group.position.set(structure.x, structure.y, structure.z);
      existing.group.rotation.y = visualRotationY;
      existing.targetDoorAngle = targetDoorAngle;
      return;
    }

    const assembled = hasModelConfig
      ? tryCreateStructureModelGroup(def, wallProfile, this.instantiateAsset)
      : null;

    if (
      existing &&
      shouldAttemptUpgrade &&
      !assembled &&
      existing.variantKey === nextVariantKey
    ) {
      existing.group.position.set(structure.x, structure.y, structure.z);
      existing.group.rotation.y = visualRotationY;
      existing.targetDoorAngle = targetDoorAngle;
      return;
    }

    const prevDoorAngle = existing?.currentDoorAngle ?? targetDoorAngle;
    if (existing) {
      this.removeEntry(structure.id, existing);
    }

    let group: THREE.Group;
    let renderKind: 'model' | 'primitive' = 'primitive';
    let highlightOutline: THREE.LineSegments | null = null;
    let disposeModel: (() => void) | null = null;

    if (assembled) {
      group = assembled.group;
      renderKind = 'model';
      disposeModel = assembled.dispose;
      group.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(group);
      highlightOutline = createHighlightOutline(
        bounds,
        this.meshCache.getEdgeMaterial('none')
      );
      group.add(highlightOutline);
    } else {
      group = this.meshCache.createInstance(def, wallProfile);
    }

    const doorLeft = def.interaction ? group.getObjectByName('Gate_Door_L') ?? null : null;
    const doorRight = def.interaction ? group.getObjectByName('Gate_Door_R') ?? null : null;
    if (doorLeft) {
      doorLeft.rotation.y = -prevDoorAngle;
    }
    if (doorRight) {
      doorRight.rotation.y = prevDoorAngle;
    }

    group.name = `Structure_${structure.id}`;
    group.userData.structureInstanceId = structure.id;
    group.position.set(structure.x, structure.y, structure.z);
    group.rotation.y = visualRotationY;
    this.root.add(group);

    this.entries.set(structure.id, {
      group,
      structureId: structure.structureId,
      variantKey: nextVariantKey,
      renderKind,
      highlightOutline,
      disposeModel,
      doorLeft,
      doorRight,
      currentDoorAngle: prevDoorAngle,
      targetDoorAngle,
      hitFlashSeconds: 0,
    });
  }

  private removeEntry(id: string, entry: StructureEntry): void {
    this.root?.remove(entry.group);
    if (entry.highlightOutline) {
      entry.highlightOutline.geometry.dispose();
    }
    // Shared GLB geometries/textures live in AssetManager; primitive ones live in meshCache.
    entry.disposeModel?.();
    this.highlightedIds.delete(id);
    this.entries.delete(id);
  }
}
