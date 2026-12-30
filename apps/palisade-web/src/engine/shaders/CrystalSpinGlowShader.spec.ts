import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { MapObjectCrystalSpinGlowSpec } from '@average.dev/palisade-shared';
import {
  createCrystalLightHaloBatch,
  createCrystalSpinMaterial,
} from './CrystalSpinGlowShader';

const TEST_SPEC: MapObjectCrystalSpinGlowSpec = {
  materialNameContains: 'Crystal_Glow',
  spinSpeed: 1.35,
  bobAmplitude: 0.045,
  bobSpeed: 2.2,
  hoverOffset: 0.085,
  tiltAmplitude: 0.045,
  coreColorHex: '#fff9e6',
  facetTintHex: '#ffd978',
  rimColorHex: '#f58b1f',
  glowIntensity: 1.45,
  haloRadius: 0.82,
  haloColorHex: '#ffca66',
  cradleGlowY: 1.142,
  cradleGlowRadius: 0.36,
  groundGlowRadius: 0.95,
};

describe('CrystalSpinGlowShader', () => {
  it('creates a ShaderMaterial deriving pivot and vertical bounds from geometry', () => {
    const geo = new THREE.OctahedronGeometry(0.21, 0);
    geo.translate(0.02, 1.39, -0.01);

    const handle = createCrystalSpinMaterial(TEST_SPEC, geo);

    expect(handle.material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(handle.material.toneMapped).toBe(true);
    expect(handle.pivot.x).toBeCloseTo(0.02, 4);
    expect(handle.pivot.y).toBeCloseTo(1.39, 4);
    expect(handle.pivot.z).toBeCloseTo(-0.01, 4);
    expect(handle.material.uniforms.uTime).toBe(handle.uTime);
    expect(handle.material.uniforms.uSpinSpeed.value).toBeCloseTo(1.35, 5);
    expect(handle.material.uniforms.uBobAmp.value).toBeCloseTo(0.045, 5);
    expect(handle.material.uniforms.uHoverOffset.value).toBeCloseTo(0.085, 5);
    expect(handle.material.uniforms.uMinY.value).toBeCloseTo(1.18, 4);
    expect(handle.material.uniforms.uMaxY.value).toBeCloseTo(1.6, 4);
    expect(handle.material.uniforms.uCoreColor.value).toBeInstanceOf(THREE.Color);
    expect(handle.material.uniforms.uFacetTint.value).toBeInstanceOf(THREE.Color);
    expect(handle.material.uniforms.uRimColor.value).toBeInstanceOf(THREE.Color);

    const overrideHandle = createCrystalSpinMaterial({ ...TEST_SPEC, pivotY: 2.0 }, geo);
    expect(overrideHandle.pivot.y).toBeCloseTo(2.0, 4);
    expect((overrideHandle.material.uniforms.uPivot.value as THREE.Vector3).y).toBeCloseTo(2.0, 4);

    handle.material.dispose();
    overrideHandle.material.dispose();
    geo.dispose();
  });

  it('builds instanced halo billboard and light pools sharing uTime and disposes cleanly', () => {
    const batch = createCrystalLightHaloBatch(
      TEST_SPEC,
      new THREE.Vector3(0, 1.39, 0),
      [
        { x: 5, y: 0, z: -5, rotationY: 0.4, scale: 1 },
        { x: -5, y: 0, z: 5, rotationY: -0.4, scale: 1.2 },
      ]
    );

    expect(batch.meshCount).toBe(2);
    const halo = batch.group.getObjectByName('CrystalHaloBillboard') as THREE.InstancedMesh;
    const pools = batch.group.getObjectByName('CrystalLightPools') as THREE.InstancedMesh;
    expect(halo).toBeInstanceOf(THREE.InstancedMesh);
    expect(pools).toBeInstanceOf(THREE.InstancedMesh);
    expect(halo.count).toBe(2);
    expect(pools.count).toBe(2);

    const haloMat = halo.material as THREE.ShaderMaterial;
    const poolMat = pools.material as THREE.ShaderMaterial;
    expect(haloMat.uniforms.uTime).toBe(batch.uTime);
    expect(poolMat.uniforms.uTime).toBe(batch.uTime);
    expect(haloMat.blending).toBe(THREE.AdditiveBlending);
    expect(poolMat.blending).toBe(THREE.AdditiveBlending);
    expect(haloMat.depthWrite).toBe(false);
    expect(poolMat.depthWrite).toBe(false);

    const haloGeoSpy = vi.spyOn(halo.geometry, 'dispose');
    const haloMatSpy = vi.spyOn(haloMat, 'dispose');
    const poolGeoSpy = vi.spyOn(pools.geometry, 'dispose');
    const poolMatSpy = vi.spyOn(poolMat, 'dispose');

    batch.dispose();
    expect(batch.group.children).toHaveLength(0);
    expect(haloGeoSpy).toHaveBeenCalledTimes(1);
    expect(haloMatSpy).toHaveBeenCalledTimes(1);
    expect(poolGeoSpy).toHaveBeenCalledTimes(1);
    expect(poolMatSpy).toHaveBeenCalledTimes(1);
  });

  it('handles zero transforms and disabled optional radii gracefully', () => {
    const emptyBatch = createCrystalLightHaloBatch(TEST_SPEC, new THREE.Vector3(0, 1.39, 0), []);
    expect(emptyBatch.meshCount).toBe(0);
    expect(emptyBatch.group.children).toHaveLength(0);
    emptyBatch.dispose();

    const poolsOnly = createCrystalLightHaloBatch(
      { ...TEST_SPEC, haloRadius: 0 },
      new THREE.Vector3(0, 1.39, 0),
      [{ x: 0, y: 0, z: 0, rotationY: 0, scale: 1 }]
    );
    expect(poolsOnly.meshCount).toBe(1);
    expect(poolsOnly.group.getObjectByName('CrystalHaloBillboard')).toBeUndefined();
    expect(poolsOnly.group.getObjectByName('CrystalLightPools')).toBeInstanceOf(
      THREE.InstancedMesh
    );
    poolsOnly.dispose();
  });
});
