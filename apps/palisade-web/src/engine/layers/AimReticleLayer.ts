import * as THREE from 'three';
import type { AimReticleState, SceneContext, SceneLayer } from '../core/SceneLayer';

/**
 * Renders the lightweight ground aim reticle ring driven by `AimController` state.
 */
export class AimReticleLayer implements SceneLayer {
  readonly id = 'aim-reticle';
  readonly subscribedStates = [] as const;

  private scene: THREE.Scene | null = null;
  private reticle: THREE.Group | null = null;
  private getAimReticleState: (() => Readonly<AimReticleState>) | undefined;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  init({ scene, getAimReticleState }: SceneContext): void {
    this.scene = scene;
    this.getAimReticleState = getAimReticleState;

    const group = new THREE.Group();
    group.name = 'AimGroundReticle';
    group.visible = false;

    const outerRingGeo = new THREE.RingGeometry(0.28, 0.35, 24);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;

    const dotGeo = new THREE.CircleGeometry(0.06, 12);
    const dotMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.rotation.x = -Math.PI / 2;
    dot.position.y = 0.002;

    group.add(outerRing, dot);
    this.geometries.push(outerRingGeo, dotGeo);
    this.materials.push(outerRingMat, dotMat);
    this.reticle = group;
    scene.add(group);
  }

  onTick(): void {
    if (!this.reticle || !this.getAimReticleState) {
      return;
    }
    const state = this.getAimReticleState();
    this.reticle.visible = state.visible;
    if (state.visible) {
      this.reticle.position.set(state.x, state.y, state.z);
    }
  }

  dispose(): void {
    if (this.scene && this.reticle) {
      this.scene.remove(this.reticle);
    }
    for (const geo of this.geometries) {
      geo.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
    this.reticle = null;
    this.getAimReticleState = undefined;
    this.scene = null;
  }
}
