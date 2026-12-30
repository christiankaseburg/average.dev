import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createShaderVfxInstance, SHADER_VFX_REGISTRY } from './ShaderVfxRegistry';

function countPointLights(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.PointLight) {
      count += 1;
    }
  });
  return count;
}

function countPointObjects(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Points) {
      count += 1;
    }
  });
  return count;
}

function countInstancedMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      count += 1;
    }
  });
  return count;
}

function countSmokePlumes(root: THREE.Object3D, name: string): number {
  let count = 0;
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh &&
      obj.name === name &&
      obj.material instanceof THREE.ShaderMaterial &&
      'uHeat' in obj.material.uniforms
    ) {
      count += 1;
    }
  });
  return count;
}

describe('InfernoAscensionVfx', () => {
  it('registers both inferno_ascension and inferno_ascension_impact presets', () => {
    expect(SHADER_VFX_REGISTRY.inferno_ascension).toBeDefined();
    expect(SHADER_VFX_REGISTRY.inferno_ascension_impact).toBeDefined();
  });

  it('uses billowing FBM smoke plumes (no rocks or dot Points), supports live aiming/launch, and disposes', () => {
    const fx = createShaderVfxInstance({
      effectId: 'inferno_ascension',
      sessionId: 'mage-1',
      x: 0,
      y: 0,
      z: 0,
      targetX: 0,
      targetY: 0.05,
      targetZ: 10,
      aimYaw: 0,
      launchOffsetSeconds: 3.15,
      radiusMeters: 4.2,
      windupSeconds: 3.15,
      durationSeconds: 4.1,
    });

    expect(countPointLights(fx.group)).toBe(0);
    expect(countPointObjects(fx.group)).toBe(0);
    expect(countInstancedMeshes(fx.group)).toBe(0);
    expect(countSmokePlumes(fx.group, 'InfernoCastSmokePlume')).toBe(12);
    // Stage 1 (rune circle + ground-swirl smoke)
    expect(fx.update(0.5)).toBe(true);
    // Stage 2 (updraft + helices + rising smoke)
    expect(fx.update(1.0)).toBe(true);
    // Stage 3 (orbital ribbons + live aim rotation) emits pooled dynamic light
    fx.updateAimYaw?.(Math.PI / 2);
    expect(fx.update(1.2)).toBe(true);
    expect(fx.getDynamicLightState?.()?.intensity ?? 0).toBeGreaterThan(0);
    // Authoritative launch redirects Stage 4 comet along live aim
    fx.onSkillLaunch?.({
      sessionId: 'mage-1',
      skillId: 'skill_inferno_ascension',
      originX: 0,
      originY: 0.5,
      originZ: 0,
      targetX: 10,
      targetY: 0.05,
      targetZ: 0,
      aimYaw: Math.PI / 2,
      speedMetersPerSec: 34,
    });
    expect(fx.update(0.2)).toBe(true);
    // Expire
    expect(fx.update(2.0)).toBe(false);
    // Safe double dispose
    expect(() => {
      fx.dispose();
      fx.dispose();
    }).not.toThrow();
  });

  it('steps through Stage 5 impact with FBM fire-to-smoke plumes (no rocks or dot Points) and expires', () => {
    const fx = createShaderVfxInstance({
      effectId: 'inferno_ascension_impact',
      x: 2,
      y: 0.05,
      z: -4,
      radiusMeters: 4.2,
      windupSeconds: 0.05,
      durationSeconds: 4.0,
    });

    expect(countPointLights(fx.group)).toBe(0);
    expect(countPointObjects(fx.group)).toBe(0);
    expect(countInstancedMeshes(fx.group)).toBe(0);
    expect(countSmokePlumes(fx.group, 'InfernoImpactFirePlume')).toBe(18);
    expect(countSmokePlumes(fx.group, 'InfernoCraterSmokePlume')).toBe(10);
    expect(fx.update(0.2)).toBe(true);
    expect(fx.getDynamicLightState?.()?.intensity ?? 0).toBeGreaterThan(0);
    expect(fx.update(1.0)).toBe(true);
    expect(fx.update(3.5)).toBe(false);
    expect(() => {
      fx.dispose();
      fx.dispose();
    }).not.toThrow();
  });
});
