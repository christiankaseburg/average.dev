import * as THREE from 'three';
import type { StructureDefinition } from '@average.dev/palisade-shared';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import {
  createWireframeStructureGroup,
  disposeObject3DResources,
  updateWireframeGroupColor,
} from './structureMeshFactory';

export const VALID_WIREFRAME_COLOR = '#3b82f6';
export const INVALID_WIREFRAME_COLOR = '#ef4444';

/**
 * Renders blue (valid) or red (invalid) wireframe build-mode previews on the snapped grid.
 * Pools wireframe mesh groups for the active structure definition to keep drag runs allocation-free.
 */
export class BuildPreviewLayer implements SceneLayer {
  readonly id = 'build-preview';
  readonly subscribedStates = ['buildPreview'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private activeStructureId: string | null = null;
  private activeDefinition: StructureDefinition | null = null;
  private readonly pool: THREE.Group[] = [];
  private visibleCount = 0;

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'BuildPreviewLayer';
    this.root = root;
    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    const preview = state.buildPreview;
    if (!preview || !preview.active || !preview.structure || preview.placements.length === 0) {
      this.hideAll();
      return;
    }

    if (this.activeStructureId !== preview.structure.id) {
      this.clearPool();
      this.activeStructureId = preview.structure.id;
      this.activeDefinition = preview.structure;
    }

    const placements = preview.placements;
    for (let i = 0; i < placements.length; i += 1) {
      const placement = placements[i];
      const group = this.ensurePoolItem(i);
      if (!group) {
        continue;
      }
      group.visible = true;
      group.position.set(placement.x, 0, placement.z);
      group.rotation.y = placement.rotationY;
      updateWireframeGroupColor(
        group,
        placement.isValid ? VALID_WIREFRAME_COLOR : INVALID_WIREFRAME_COLOR
      );
    }

    for (let i = placements.length; i < this.pool.length; i += 1) {
      this.pool[i].visible = false;
    }
    this.visibleCount = placements.length;
  }

  getVisiblePreviewCount(): number {
    return this.visibleCount;
  }

  getPreviewGroupAt(index: number): THREE.Group | undefined {
    return this.pool[index];
  }

  dispose(): void {
    this.clearPool();
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
  }

  private ensurePoolItem(index: number): THREE.Group | null {
    if (this.pool[index]) {
      return this.pool[index];
    }
    if (!this.root || !this.activeDefinition) {
      return null;
    }
    const group = createWireframeStructureGroup(
      this.activeDefinition,
      VALID_WIREFRAME_COLOR
    );
    this.root.add(group);
    this.pool.push(group);
    return group;
  }

  private hideAll(): void {
    for (const group of this.pool) {
      group.visible = false;
    }
    this.visibleCount = 0;
  }

  private clearPool(): void {
    for (const group of this.pool) {
      this.root?.remove(group);
      disposeObject3DResources(group);
    }
    this.pool.length = 0;
    this.activeStructureId = null;
    this.activeDefinition = null;
    this.visibleCount = 0;
  }
}
