import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ShaderVfxLayer } from './ShaderVfxLayer';

describe('ShaderVfxLayer', () => {
  it('prewarms shaders on init, drives a single pooled PointLight, and disposes cleanly', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const compileSpy = vi.fn();
    const renderer = { compile: compileSpy } as unknown as THREE.WebGLRenderer;
    const layer = new ShaderVfxLayer();

    layer.init({ scene, camera, renderer });
    expect(compileSpy).toHaveBeenCalledWith(scene, camera);
    expect(layer.getPooledLight()).toBeInstanceOf(THREE.PointLight);
    expect(layer.getPooledLight()?.intensity).toBe(0);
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

    // Inferno impact drives the single pooled PointLight without adding new scene lights
    layer.onEvent({
      type: 'evt:player:skill_impact',
      payload: {
        sessionId: 'mage-1',
        skillId: 'skill_inferno_ascension',
        effectId: 'inferno_ascension_impact',
        hitX: 3,
        hitY: 0.05,
        hitZ: -2,
        radiusMeters: 4.2,
        colorPrimary: '#ff5a1f',
        colorSecondary: '#ffd166',
      },
    });
    layer.onTick(0.1);
    expect(layer.getPooledLight()?.intensity).toBeGreaterThan(0);
    expect(layer.getPooledLight()?.position.x).toBeCloseTo(3, 3);
    layer.onTick(4.2);
    expect(layer.getActiveEffectCount()).toBe(0);
    expect(layer.getPooledLight()?.intensity).toBe(0);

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

    // Plague Alchemist regular attack VFX (alchemist_flask_cast) via evt:npc:attack
    layer.onEvent({
      type: 'evt:npc:attack',
      payload: {
        npcId: 'mage-npc-1',
        archetypeId: 'npc_battle_mage',
        targetId: 'player-1',
        aimYaw: 0.4,
        clipName: 'Attack_1',
        x: -2,
        y: 0,
        z: 4,
        effectId: 'alchemist_flask_cast',
        radiusMeters: 1.7,
        durationSeconds: 0.7,
        colorPrimary: '#f97316',
        colorSecondary: '#4ade80',
      },
    });
    expect(layer.getActiveEffectCount()).toBe(1);
    layer.onTick(0.15);
    expect(layer.getPooledLight()?.intensity).toBeGreaterThan(0);
    layer.onTick(0.8);
    expect(layer.getActiveEffectCount()).toBe(0);

    // Plague Alchemist special attack VFX (alchemist_plague_nova) via evt:npc:special_attack
    layer.onEvent({
      type: 'evt:npc:special_attack',
      payload: {
        npcId: 'mage-npc-1',
        archetypeId: 'npc_battle_mage',
        effectId: 'alchemist_plague_nova',
        clipName: 'Special_Attack',
        x: 0,
        y: 0.05,
        z: 2,
        radiusMeters: 4.0,
        windupSeconds: 0.7,
        durationSeconds: 1.65,
        aimYaw: 0,
        colorPrimary: '#22c55e',
        colorSecondary: '#a855f7',
      },
    });
    expect(layer.getActiveEffectCount()).toBe(1);
    layer.onTick(0.9);
    expect(layer.getPooledLight()?.intensity).toBeGreaterThan(0);
    layer.onTick(1.0);
    expect(layer.getActiveEffectCount()).toBe(0);

    layer.dispose();
    expect(layer.getPooledLight()).toBeNull();
  });
});
