import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createResourceDissolveMaterial,
  createShockwaveRingMaterial,
} from './resourceTransformShaders';

describe('resourceTransformShaders', () => {
  it('creates wood and stone dissolve materials with distinct transformation uniforms', () => {
    const woodMat = createResourceDissolveMaterial('wood', { height: 4.2 });
    const stoneMat = createResourceDissolveMaterial('stone', { height: 1.45 });

    expect(woodMat.vertexShader).toContain('uTremorStrength');
    expect(woodMat.fragmentShader).toContain('discard;');
    expect(woodMat.uniforms.uProgress.value).toBe(0);
    expect(woodMat.uniforms.uShatterStrength.value).toBe(0);
    expect(woodMat.uniforms.uTremorStrength.value).toBeGreaterThan(0);

    expect(stoneMat.uniforms.uShatterStrength.value).toBeGreaterThan(0);
    expect(stoneMat.uniforms.uTremorStrength.value).toBe(0);
    expect(
      (woodMat.uniforms.uEdgeColorA.value as THREE.Color).getHexString()
    ).not.toBe(
      (stoneMat.uniforms.uEdgeColorA.value as THREE.Color).getHexString()
    );

    woodMat.dispose();
    stoneMat.dispose();
  });

  it('creates additive shockwave ring shader materials for both wood and stone', () => {
    const woodRing = createShockwaveRingMaterial('wood');
    const stoneRing = createShockwaveRingMaterial('stone');

    expect(woodRing.transparent).toBe(true);
    expect(woodRing.depthWrite).toBe(false);
    expect(woodRing.blending).toBe(THREE.AdditiveBlending);
    expect(stoneRing.fragmentShader).toContain('uColorInner');
    expect(stoneRing.uniforms.uProgress.value).toBe(0);

    woodRing.dispose();
    stoneRing.dispose();
  });
});
