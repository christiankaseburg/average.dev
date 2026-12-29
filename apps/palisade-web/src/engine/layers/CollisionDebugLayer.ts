import * as THREE from 'three';
import {
  PLAYGROUND_DEFAULT_MAP_ID,
  buildMapColliders,
  buildStructureColliders,
  getMapDefinition,
  getStructureDefinition,
} from '@average.dev/palisade-shared';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

/**
 * Optional debug wireframe layer toggled from the F3 Performance Debug Window.
 * Draws zero geometry while disabled.
 */
export class CollisionDebugLayer implements SceneLayer {
  readonly id = 'collision-debug';
  readonly subscribedStates = [
    'mapId',
    'resources',
    'structures',
    'showCollisionDebug',
  ] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'CollisionDebugLayer';
    this.root = root;
    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.clear();
    if (!this.root || !state.showCollisionDebug) {
      return;
    }

    const map =
      getMapDefinition(state.mapId ?? PLAYGROUND_DEFAULT_MAP_ID) ??
      getMapDefinition(PLAYGROUND_DEFAULT_MAP_ID);
    if (!map) {
      return;
    }

    const boundMat = new THREE.LineBasicMaterial({ color: '#22d3ee' });
    const boxMat = new THREE.LineBasicMaterial({ color: '#f59e0b' });
    const circleMat = new THREE.LineBasicMaterial({ color: '#22c55e' });
    const nbzMat = new THREE.LineBasicMaterial({ color: '#ef4444' });
    const structMat = new THREE.LineBasicMaterial({ color: '#60a5fa' });
    this.disposables.push(boundMat, boxMat, circleMat, nbzMat, structMat);

    // Playable map boundary
    const boundBoxGeo = new THREE.BoxGeometry(map.playableSize, 2.0, map.playableSize);
    const boundGeo = new THREE.EdgesGeometry(boundBoxGeo);
    boundBoxGeo.dispose();
    const boundLines = new THREE.LineSegments(boundGeo, boundMat);
    boundLines.position.set(0, 1.0, 0);
    this.root.add(boundLines);
    this.disposables.push(boundGeo);

    const mapCol = buildMapColliders(map, state.resources);
    const addBox = (
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
      mat: THREE.LineBasicMaterial
    ): void => {
      const boxGeo = new THREE.BoxGeometry(
        Math.max(0.05, maxX - minX),
        Math.max(0.05, maxY - minY),
        Math.max(0.05, maxZ - minZ)
      );
      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const lines = new THREE.LineSegments(edgeGeo, mat);
      lines.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
      this.root?.add(lines);
      this.disposables.push(edgeGeo);
    };

    for (const box of mapCol.movementBoxes) {
      addBox(box.minX, box.maxX, box.minY, box.maxY, box.minZ, box.maxZ, boxMat);
    }

    for (const c of mapCol.movementCircles) {
      const cylGeo = new THREE.CylinderGeometry(c.radius, c.radius, 1.8, 12, 1, true);
      const edgeGeo = new THREE.EdgesGeometry(cylGeo);
      cylGeo.dispose();
      const lines = new THREE.LineSegments(edgeGeo, circleMat);
      lines.position.set(c.x, 0.9, c.z);
      this.root.add(lines);
      this.disposables.push(edgeGeo);
    }

    for (const zone of map.noBuildZones) {
      addBox(zone.minX, zone.maxX, 0.04, 0.2, zone.minZ, zone.maxZ, nbzMat);
    }

    if (state.structures && state.structures.length > 0) {
      const structBoxes = buildStructureColliders(state.structures, getStructureDefinition);
      for (const box of structBoxes) {
        addBox(box.minX, box.maxX, box.minY, box.maxY, box.minZ, box.maxZ, structMat);
      }
    }
  }

  dispose(): void {
    this.clear();
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
  }

  private clear(): void {
    if (this.root) {
      while (this.root.children.length > 0) {
        this.root.remove(this.root.children[0]);
      }
    }
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];
  }
}
