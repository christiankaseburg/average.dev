import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createArcaneElectricalSurgeMaterial,
  createArcanePortalMaterial,
  createArcaneWallLightningMaterial,
} from './ArcanePortalShader';

describe('ArcanePortalShader', () => {
  it('computes uBoundsMin/uBoundsMax from geometry even when TEXCOORD_0 (uv) is missing', () => {
    const geo = new THREE.BoxGeometry(0.92, 1.84, 0.04);
    geo.translate(0, 1.02, 0);
    // Simulate gltf-transform prune stripping uv from untextured primitives
    geo.deleteAttribute('uv');
    expect(geo.getAttribute('uv')).toBeUndefined();

    const portal = createArcanePortalMaterial('#2563eb', '#38bdf8', geo);
    const min = portal.material.uniforms.uBoundsMin.value as THREE.Vector3;
    const max = portal.material.uniforms.uBoundsMax.value as THREE.Vector3;
    expect(min.x).toBeCloseTo(-0.46, 3);
    expect(max.x).toBeCloseTo(0.46, 3);
    expect(min.y).toBeCloseTo(0.1, 3);
    expect(max.y).toBeCloseTo(1.94, 3);

    portal.update(0.25);
    portal.update(0.5);
    expect(portal.material.uniforms.uTime.value).toBeCloseTo(0.75, 4);

    portal.setOpenAmount(1.8);
    expect(portal.material.uniforms.uOpenAmount.value).toBe(1);
    portal.setOpenAmount(-0.4);
    expect(portal.material.uniforms.uOpenAmount.value).toBe(0);

    portal.dispose();
    geo.dispose();
  });

  it('creates electrical surge and wall lightning materials with fallback bounds and updates cleanly', () => {
    const surge = createArcaneElectricalSurgeMaterial('#2563eb', '#38bdf8');
    expect(surge.material.blending).toBe(THREE.AdditiveBlending);
    expect(surge.material.uniforms.uTime.value).toBe(0);
    surge.update(0.4);
    expect(surge.material.uniforms.uTime.value).toBeCloseTo(0.4, 4);
    surge.setOpenAmount(0.6);
    expect(surge.material.uniforms.uOpenAmount.value).toBeCloseTo(0.6, 4);
    surge.dispose();

    const wall = createArcaneWallLightningMaterial('#2563eb', '#38bdf8');
    expect(wall.material.blending).toBe(THREE.AdditiveBlending);
    expect(wall.material.fragmentShader).toContain('vWorldPos');
    wall.update(0.9);
    expect(wall.material.uniforms.uTime.value).toBeCloseTo(0.9, 4);
    wall.dispose();
  });
});
