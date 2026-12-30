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

    // Playable map boundary (circular deck ring for floating arenas)
    if (map.voidFall) {
      const r = map.voidFall.deckRadiusMeters;
      const segs = 48;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i += 1) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0.08, Math.sin(a) * r));
      }
      const ringGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const ringLine = new THREE.Line(ringGeo, boundMat);
      this.root.add(ringLine);
      this.disposables.push(ringGeo);
    } else {
      const boundBoxGeo = new THREE.BoxGeometry(map.playableSize, 2.0, map.playableSize);
      const boundGeo = new THREE.EdgesGeometry(boundBoxGeo);
      boundBoxGeo.dispose();
      const boundLines = new THREE.LineSegments(boundGeo, boundMat);
      boundLines.position.set(0, 1.0, 0);
      this.root.add(boundLines);
      this.disposables.push(boundGeo);
    }

    const mapCol = buildMapColliders(map, state.resources);
    const addBox = (
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
      mat: THREE.LineBasicMaterial,
      rotationY = 0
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
      if (rotationY !== 0) {
        lines.rotation.y = rotationY;
      }
      this.root?.add(lines);
      this.disposables.push(edgeGeo);
    };

    for (const box of mapCol.movementBoxes) {
      if (
        box.rotationY !== undefined &&
        box.centerX !== undefined &&
        box.centerZ !== undefined &&
        box.halfWidth !== undefined &&
        box.halfDepth !== undefined
      ) {
        addBox(
          box.centerX - box.halfWidth,
          box.centerX + box.halfWidth,
          box.minY,
          box.maxY,
          box.centerZ - box.halfDepth,
          box.centerZ + box.halfDepth,
          boxMat,
          box.rotationY
        );
      } else {
        addBox(box.minX, box.maxX, box.minY, box.maxY, box.minZ, box.maxZ, boxMat);
      }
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
