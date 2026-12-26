import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  GORLOCK_ARC_SEGMENTS,
  GORLOCK_GEAR_NODE_PAIRS,
  buildJaggedArcRibbonPositions,
  createArcRibbonGeometry,
  createGorlockArcMaterial,
  enhanceGorlockGearMaterial,
  nextSparkDelaySeconds,
  pickGearArcPair,
} from './gorlockShaders';

describe('gorlockShaders', () => {
  it('clones gear MeshStandardMaterial and initializes electric shader uniforms', () => {
    const source = new THREE.MeshStandardMaterial({
      name: 'Gorlock_Gears',
      color: '#d4af37',
    });

    const { material, uniforms } = enhanceGorlockGearMaterial(source);
    expect(material).not.toBe(source);
    expect(material.userData.gearFx).toBe(true);
    expect(material.customProgramCacheKey()).toBe('gorlock-gear-electric-v1');
    expect(uniforms.uTime.value).toBe(0);
    expect(uniforms.uAlive.value).toBe(1);
    expect(uniforms.uSparkPulse.value).toBe(0);

    material.dispose();
    source.dispose();
  });

  it('creates an additive transparent lightning arc ShaderMaterial', () => {
    const mat = createGorlockArcMaterial();
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.blending).toBe(THREE.AdditiveBlending);
    expect(mat.side).toBe(THREE.DoubleSide);
    expect(mat.uniforms.uAlpha.value).toBe(0);
    mat.dispose();
  });

  it('generates jagged arc ribbon positions pinned to exact endpoints', () => {
    const geom = createArcRibbonGeometry(GORLOCK_ARC_SEGMENTS);
    const attr = geom.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const start = new THREE.Vector3(0, 1, 0);
    const end = new THREE.Vector3(1, 2, 0);

    buildJaggedArcRibbonPositions(start, end, arr, GORLOCK_ARC_SEGMENTS, 0.05, 0.15, 7);

    // Midpoint of first vertex pair equals start; last pair equals end.
    const startMid = new THREE.Vector3(
      (arr[0] + arr[3]) * 0.5,
      (arr[1] + arr[4]) * 0.5,
      (arr[2] + arr[5]) * 0.5
    );
    const last = GORLOCK_ARC_SEGMENTS * 6;
    const endMid = new THREE.Vector3(
      (arr[last] + arr[last + 3]) * 0.5,
      (arr[last + 1] + arr[last + 4]) * 0.5,
      (arr[last + 2] + arr[last + 5]) * 0.5
    );

    expect(startMid.distanceTo(start)).toBeLessThan(1e-4);
    expect(endMid.distanceTo(end)).toBeLessThan(1e-4);
    geom.dispose();
  });

  it('schedules faster sparks while attacking/hurt and slower while dead', () => {
    const attackDelay = nextSparkDelaySeconds('attacking', 0.5);
    const hurtDelay = nextSparkDelaySeconds('hurt', 0.5);
    const idleDelay = nextSparkDelaySeconds('idle', 0.5);
    const deadDelay = nextSparkDelaySeconds('dead', 0.5);

    expect(attackDelay).toBeLessThan(idleDelay);
    expect(hurtDelay).toBeLessThan(idleDelay);
    expect(deadDelay).toBeGreaterThan(idleDelay);

    expect(pickGearArcPair([], 0.3)).toBeNull();
    expect(pickGearArcPair(GORLOCK_GEAR_NODE_PAIRS, 0.0)).toEqual(
      GORLOCK_GEAR_NODE_PAIRS[0]
    );
    expect(pickGearArcPair(GORLOCK_GEAR_NODE_PAIRS, 0.99)).toEqual(
      GORLOCK_GEAR_NODE_PAIRS[GORLOCK_GEAR_NODE_PAIRS.length - 1]
    );
  });
});
