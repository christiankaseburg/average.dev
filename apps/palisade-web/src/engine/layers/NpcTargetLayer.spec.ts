import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { NpcTargetLayer } from './NpcTargetLayer';

describe('NpcTargetLayer', () => {
  it('renders and cleans up training dummy NPCs and handles hit recoil events', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new NpcTargetLayer();
    layer.init({ scene, camera, renderer });

    const state = {
      players: [],
      npcs: [
        {
          id: 'dummy-1',
          name: 'Dummy',
          kind: 'training_dummy' as const,
          x: 0,
          y: 0.5,
          z: -5,
          rotationY: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
        },
      ],
    };

    layer.onStateChange(new Set(['npcs']), state);
    expect(layer.getNpcCount()).toBe(1);

    layer.onEvent({
      type: 'evt:combat:hit',
      payload: {
        attackerId: 'p1',
        targetId: 'dummy-1',
        targetKind: 'npc',
        damage: 25,
        remainingHp: 75,
        maxHp: 100,
        eliminated: false,
        hitX: 0,
        hitY: 1.2,
        hitZ: -5,
      },
    });
    layer.onTick(0.1, state);
    layer.onStateChange(new Set(['npcs']), { players: [], npcs: [] });
    expect(layer.getNpcCount()).toBe(0);

    layer.dispose();
  });
});
