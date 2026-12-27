import * as THREE from 'three';
import {
  getStructureDefinition,
  type StructureDefinitionResolver,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import { StructureMeshResourceCache } from './structureMeshFactory';

interface StructureEntry {
  group: THREE.Group;
  structureId: string;
}

/**
 * Renders placed structures grounded at Y = 0 and diffs `WorldRenderState.structures` by ID.
 * Reuses shared geometries/materials via StructureMeshResourceCache, supports hover/selection
 * highlights, and provides raycast picking without running on idle RAF frames.
 */
export class StructureLayer implements SceneLayer {
  readonly id = 'structures';
  readonly subscribedStates = [
    'structures',
    'selectedStructureId',
    'hoveredStructureId',
  ] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly resolveDefinition: StructureDefinitionResolver;
  private readonly meshCache = new StructureMeshResourceCache();
  private readonly entries = new Map<string, StructureEntry>();
  private readonly highlightedIds = new Set<string>();

  constructor(resolveDefinition: StructureDefinitionResolver = getStructureDefinition) {
    this.resolveDefinition = resolveDefinition;
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'StructureLayer';
    this.root = root;
    scene.add(root);
  }

  onStateChange(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    if (changed.has('structures')) {
      this.syncAllStructures(state.structures ?? []);
    }

    if (
      changed.has('structures') ||
      changed.has('selectedStructureId') ||
      changed.has('hoveredStructureId')
    ) {
      this.syncHighlights(
        state.selectedStructureId ?? null,
        state.hoveredStructureId ?? null
      );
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

  dispose(): void {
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
    for (const structure of structures) {
      activeIds.add(structure.id);
      this.syncStructure(structure);
    }

    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.removeEntry(id, entry);
      }
    }
  }

  private syncHighlights(
    selectedId: string | null,
    hoveredId: string | null
  ): void {
    for (const prevId of this.highlightedIds) {
      const entry = this.entries.get(prevId);
      if (entry) {
        this.meshCache.setHighlightState(entry.group, 'none');
      }
    }
    this.highlightedIds.clear();

    if (hoveredId && hoveredId !== selectedId) {
      const hovered = this.entries.get(hoveredId);
      if (hovered) {
        this.meshCache.setHighlightState(hovered.group, 'hovered');
        this.highlightedIds.add(hoveredId);
      }
    }

    if (selectedId) {
      const selected = this.entries.get(selectedId);
      if (selected) {
        this.meshCache.setHighlightState(selected.group, 'selected');
        this.highlightedIds.add(selectedId);
      }
    }
  }

  private syncStructure(structure: StructureSnapshot): void {
    if (!this.root) {
      return;
    }

    const existing = this.entries.get(structure.id);
    if (existing && existing.structureId === structure.structureId) {
      existing.group.position.set(structure.x, structure.y, structure.z);
      existing.group.rotation.y = structure.rotationY;
      return;
    }

    if (existing) {
      this.removeEntry(structure.id, existing);
    }

    const def = this.resolveDefinition(structure.structureId);
    if (!def) {
      return;
    }

    const group = this.meshCache.createInstance(def);
    group.name = `Structure_${structure.id}`;
    group.userData.structureInstanceId = structure.id;
    group.position.set(structure.x, structure.y, structure.z);
    group.rotation.y = structure.rotationY;
    this.root.add(group);

    this.entries.set(structure.id, {
      group,
      structureId: structure.structureId,
    });
  }

  private removeEntry(id: string, entry: StructureEntry): void {
    // Shared geometries/materials live in this.meshCache and are disposed in dispose().
    this.root?.remove(entry.group);
    this.highlightedIds.delete(id);
    this.entries.delete(id);
  }
}
