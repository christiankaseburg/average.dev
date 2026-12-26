import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PlayerBoxLayer } from './PlayerBoxLayer';

function createContext(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer } {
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
    layer.init(ctx);

    layer.update(0.016, {
      players: [
        { sessionId: 'p1', name: 'One', color: '#2F855A', x: 0, y: 0.5, z: 0, isLocal: true },
        { sessionId: 'p2', name: 'Two', color: '#D69E2E', x: 3.5, y: 0.5, z: 0 },
      ],
    });
    expect(layer.getPlayerCount()).toBe(2);

    const root = ctx.scene.getObjectByName('PlayerBoxLayer');
    expect(root?.children.length).toBe(2);

    // Update position & remove p2
    layer.update(0.016, {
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
});
