import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { WorldStateKey } from '../core/SceneLayer';
import { PlayerBoxLayer } from './PlayerBoxLayer';

const PLAYERS_KEY = new Set<WorldStateKey>(['players']);

function createContext(): {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
} {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
  };
}

describe('PlayerBoxLayer', () => {
  it('adds, updates, and removes player box meshes by sessionId', () => {
    const ctx = createContext();
    const layer = new PlayerBoxLayer();
    expect(layer.subscribedStates).toEqual(['players']);
    layer.init(ctx);

    layer.onStateChange(PLAYERS_KEY, {
      players: [
        { sessionId: 'p1', name: 'One', color: '#2F855A', x: 0, y: 0.5, z: 0, isLocal: true },
        { sessionId: 'p2', name: 'Two', color: '#D69E2E', x: 3.5, y: 0.5, z: 0 },
      ],
    });
    expect(layer.getPlayerCount()).toBe(2);

    const root = ctx.scene.getObjectByName('PlayerBoxLayer');
    expect(root?.children.length).toBe(2);

    // Update position & remove p2
    layer.onTick(0.016, {
      players: [
        { sessionId: 'p1', name: 'One', color: '#2F855A', x: 2, y: 0.5, z: -1, isLocal: true },
      ],
    });
    expect(layer.getPlayerCount()).toBe(1);
    const p1 = ctx.scene.getObjectByName('PlayerBox_p1');
    expect(p1?.position.x).toBe(2);
    expect(p1?.position.z).toBe(-1);

    layer.dispose();
    expect(layer.getPlayerCount()).toBe(0);
    expect(ctx.scene.getObjectByName('PlayerBoxLayer')).toBeUndefined();
  });

  it('renders facing visors and smoothly interpolates remote players across frames', () => {
    const ctx = createContext();
    const layer = new PlayerBoxLayer();
    layer.init(ctx);

    layer.onStateChange(PLAYERS_KEY, {
      players: [
        { sessionId: 'remote', name: 'Bob', color: '#D69E2E', x: 0, y: 0.5, z: 0, rotationY: 0 },
      ],
    });

    const remoteGroup = ctx.scene.getObjectByName('PlayerBox_remote');
    expect(remoteGroup).toBeDefined();
    if (!remoteGroup) {
      throw new Error('Expected remote player group to exist');
    }
    expect(remoteGroup.getObjectByName('PlayerVisor_remote')).toBeDefined();

    // Update target via onStateChange (dt=0) — should not snap immediately
    layer.onStateChange(PLAYERS_KEY, {
      players: [
        {
          sessionId: 'remote',
          name: 'Bob',
          color: '#D69E2E',
          x: 4,
          y: 0.5,
          z: 0,
          rotationY: Math.PI / 2,
        },
      ],
    });
    expect(remoteGroup.position.x).toBe(0);

    // Advance one frame — moves partway toward target
    layer.onTick(0.016, {
      players: [
        {
          sessionId: 'remote',
          name: 'Bob',
          color: '#D69E2E',
          x: 4,
          y: 0.5,
          z: 0,
          rotationY: Math.PI / 2,
        },
      ],
    });
    expect(remoteGroup.position.x).toBeGreaterThan(0);
    expect(remoteGroup.position.x).toBeLessThan(4);
    expect(remoteGroup.rotation.y).toBeGreaterThan(0);
    expect(remoteGroup.rotation.y).toBeLessThan(Math.PI / 2);

    // Advance many frames — converges to target
    for (let i = 0; i < 60; i += 1) {
      layer.onTick(0.016, {
        players: [
          {
            sessionId: 'remote',
            name: 'Bob',
            color: '#D69E2E',
            x: 4,
            y: 0.5,
            z: 0,
            rotationY: Math.PI / 2,
          },
        ],
      });
    }
    expect(remoteGroup.position.x).toBeCloseTo(4, 2);
    expect(remoteGroup.rotation.y).toBeCloseTo(Math.PI / 2, 2);

    layer.dispose();
  });
});
