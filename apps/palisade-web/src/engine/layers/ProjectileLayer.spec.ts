import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ProjectileLayer } from './ProjectileLayer';

describe('ProjectileLayer', () => {
  it('spawns, extrapolates, and disposes projectiles via instanced batches without per-arrow groups', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new ProjectileLayer();
    layer.init({ scene, camera, renderer });

    const projectiles = Array.from({ length: 50 }, (_, idx) => ({
      id: `arrow-${idx}`,
      definitionId: 'wood_arrow',
      ownerId: 'u2',
      x: idx * 0.2,
      y: 1.2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 24,
      createdAtMs: 0,
    }));
    projectiles.push({
      id: 'orb-1',
      definitionId: 'arcane_orb',
      ownerId: 'u1',
      x: 0,
      y: 1.2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 18,
      createdAtMs: 0,
    });

    const state = { players: [], projectiles };
    layer.onStateChange(new Set(['projectiles']), state);
    expect(layer.getActiveCount()).toBe(51);

    const root = scene.getObjectByName('ProjectileLayer');
    expect(root?.children.length).toBe(7);
    const boltBatch = scene.getObjectByName('ProjectileBatch_Bolt') as THREE.InstancedMesh;
    const orbBatch = scene.getObjectByName('ProjectileBatch_Orb') as THREE.InstancedMesh;
    const haloBatch = scene.getObjectByName('ProjectileBatch_Halo') as THREE.InstancedMesh;
    const trailBatch = scene.getObjectByName('ProjectileBatch_Trail') as THREE.InstancedMesh;
    const burstBatch = scene.getObjectByName('ProjectileBatch_Burst') as THREE.InstancedMesh;
    expect(boltBatch.count).toBe(50);
    expect(orbBatch.count).toBe(1);
    expect(haloBatch.count).toBe(1);
    expect(trailBatch.count).toBe(51);

    layer.onTick(0.05, state);
    layer.onEvent({
      type: 'evt:combat:hit',
      payload: {
        attackerId: 'u1',
        targetId: 't1',
        targetKind: 'npc',
        damage: 18,
        remainingHp: 82,
        maxHp: 100,
        eliminated: false,
        hitX: 0,
        hitY: 1.2,
        hitZ: 2,
        projectileDefinitionId: 'arcane_orb',
      },
    });
    layer.onTick(0.05, state);
    expect(burstBatch.count).toBe(1);

    layer.onTick(0.3, { players: [], projectiles: [] });
    expect(layer.getActiveCount()).toBe(0);
    expect(boltBatch.count).toBe(0);
    expect(orbBatch.count).toBe(0);
    expect(burstBatch.count).toBe(0);

    layer.dispose();
  });
});
