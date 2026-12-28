import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ProjectileLayer } from './ProjectileLayer';

describe('ProjectileLayer', () => {
  it('spawns, extrapolates, and disposes projectiles by visual preset without weapon coupling', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new ProjectileLayer();
    layer.init({ scene, camera, renderer });

    const state = {
      players: [],
      projectiles: [
        {
          id: 'p-1',
          definitionId: 'arcane_orb',
          ownerId: 'u1',
          x: 0,
          y: 1.2,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 18,
          createdAtMs: 0,
        },
        {
          id: 'p-2',
          definitionId: 'wood_arrow',
          ownerId: 'u2',
          x: 2,
          y: 1.2,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 24,
          createdAtMs: 0,
        },
      ],
    };

    layer.onStateChange(new Set(['projectiles']), state);
    expect(layer.getActiveCount()).toBe(2);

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
    layer.onTick(0.3, { players: [], projectiles: [] });
    expect(layer.getActiveCount()).toBe(0);

    layer.dispose();
  });
});
