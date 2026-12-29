import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { AimReticleState } from '../core/SceneLayer';
import { AimReticleLayer } from './AimReticleLayer';

describe('AimReticleLayer', () => {
  it('syncs visibility and world position from SceneContext.getAimReticleState and disposes cleanly', () => {
    const scene = new THREE.Scene();
    const state: AimReticleState = { visible: false, x: 0, y: 0.03, z: 0 };
    const layer = new AimReticleLayer();
    layer.init({
      scene,
      camera: new THREE.PerspectiveCamera(),
      renderer: {} as THREE.WebGLRenderer,
      getAimReticleState: () => state,
    });

    const reticle = scene.getObjectByName('AimGroundReticle');
    expect(reticle).toBeDefined();
    expect(reticle?.visible).toBe(false);

    state.visible = true;
    state.x = 5.5;
    state.z = -3.2;
    layer.onTick();
    expect(reticle?.visible).toBe(true);
    expect(reticle?.position.x).toBeCloseTo(5.5, 5);
    expect(reticle?.position.z).toBeCloseTo(-3.2, 5);

    layer.dispose();
    expect(scene.getObjectByName('AimGroundReticle')).toBeUndefined();
  });
});
