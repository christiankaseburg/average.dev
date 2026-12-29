import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ShaderVfxLayer } from './ShaderVfxLayer';

describe('ShaderVfxLayer', () => {
  it('spawns, updates, expires, and disposes boss special attack GLSL effects', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new ShaderVfxLayer();

    layer.init({ scene, camera, renderer });
    expect(layer.getActiveEffectCount()).toBe(0);

    layer.onEvent({
      type: 'evt:npc:special_attack',
      payload: {
        npcId: 'boss-1',
        archetypeId: 'npc_minotaur_boss',
        effectId: 'boss_seismic_slam',
        clipName: 'Special_Attack',
        x: 2,
        y: 0.05,
        z: -3,
        radiusMeters: 4.5,
        windupSeconds: 0.65,
        durationSeconds: 1.5,
        aimYaw: 0,
        colorPrimary: '#ff5a1f',
        colorSecondary: '#fbbf24',
      },
    });
    expect(layer.getActiveEffectCount()).toBe(1);

    layer.onTick(0.5);
    expect(layer.getActiveEffectCount()).toBe(1);

    layer.onTick(1.2);
    expect(layer.getActiveEffectCount()).toBe(0);

    // Fire arrow impact spawns fire_arrow_burst shader VFX automatically
    layer.onEvent({
      type: 'evt:projectile:impact',
      payload: {
        projectileId: 'proj-fire-1',
        definitionId: 'fire_arrow',
        surface: 'ground',
        hitX: 1,
        hitY: 0.05,
        hitZ: 2,
      },
    });
    expect(layer.getActiveEffectCount()).toBe(1);
    layer.onTick(0.5);
    expect(layer.getActiveEffectCount()).toBe(0);

    layer.dispose();
  });
});
