import * as THREE from 'three';
import { UV_MAP_CONFIG } from '@average.dev/palisade-shared';
import type { SceneContext, SceneLayer } from '../core/SceneLayer';
import { createUvGridTexture } from '../textures/uvGridTexture';

/**
 * Renders the clean, borderless Blender UV Editor-style ground plane.
 * Shared identically by the multiplayer Game and Developer Studio Playground.
 */
export class UvEditorMapLayer implements SceneLayer {
  readonly id = 'uv-editor-map';
  readonly subscribedStates = [] as const;

  private group: THREE.Group | null = null;
  private scene: THREE.Scene | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const group = new THREE.Group();
    group.name = 'UvEditorMapLayer';
    this.group = group;

    const mapSize = UV_MAP_CONFIG.size;

    const texture = createUvGridTexture();
    const planeGeo = new THREE.PlaneGeometry(mapSize, mapSize, 1, 1);
    const planeMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.92,
      metalness: 0.04,
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    plane.name = 'UvEditorGround';
    group.add(plane);

    const gridHelper = new THREE.GridHelper(mapSize, mapSize, '#525459', '#3a3c40');
    gridHelper.position.y = 0.01;
    const gridMat = gridHelper.material;
    if (Array.isArray(gridMat)) {
      for (const m of gridMat) {
        m.transparent = true;
        m.opacity = 0.18;
      }
    } else {
      gridMat.transparent = true;
      gridMat.opacity = 0.18;
    }
    group.add(gridHelper);

    this.disposables = [texture, planeGeo, planeMat, gridHelper.geometry];
    if (Array.isArray(gridMat)) {
      this.disposables.push(...gridMat);
    } else {
      this.disposables.push(gridMat);
    }

    scene.add(group);
  }

  dispose(): void {
    if (this.scene && this.group) {
      this.scene.remove(this.group);
    }
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];
    this.group = null;
    this.scene = null;
  }
}
