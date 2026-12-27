import * as THREE from 'three';
import {
  getStructureDefinition,
  type StructureDefinitionResolver,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import type { SceneContext, SceneLayer, WorldRenderState } from '../core/SceneLayer';
import {
  createSolidStructureGroup,
  disposeObject3DResources,
} from './structureMeshFactory';

interface StructureEntry {
  group: THREE.Group;
  structureId: string;
}

/**
 * Renders placed structures grounded at Y = 0 and diffs `WorldRenderState.structures` by ID.
 * Supports custom definition resolvers so Playground can preview additional test structures.
 */
export class StructureLayer implements SceneLayer {
  readonly id = 'structures';

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly resolveDefinition: StructureDefinitionResolver;
  private readonly entries = new Map<string, StructureEntry>();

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

  update(_dtSeconds: number, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    const structures = state.structures ?? [];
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

  getStructureCount(): number {
    return this.entries.size;
  }

  dispose(): void {
    for (const [id, entry] of this.entries) {
      this.removeEntry(id, entry);
    }
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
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

    const group = createSolidStructureGroup(def);
    group.name = `Structure_${structure.id}`;
    group.position.set(structure.x, structure.y, structure.z);
    group.rotation.y = structure.rotationY;
    this.root.add(group);

    this.entries.set(structure.id, {
      group,
      structureId: structure.structureId,
    });
  }

  private removeEntry(id: string, entry: StructureEntry): void {
    this.root?.remove(entry.group);
    disposeObject3DResources(entry.group);
    this.entries.delete(id);
  }
}
