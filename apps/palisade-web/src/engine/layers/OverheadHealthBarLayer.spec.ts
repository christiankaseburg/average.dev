import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OverheadHealthBarLayer } from './OverheadHealthBarLayer';

describe('OverheadHealthBarLayer', () => {
  it('renders health bars strictly for non-local players and NPCs', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new OverheadHealthBarLayer({
      getPlayerVisualPosition: () => ({ x: 3, y: 0.5, z: -2 }),
    });
    layer.init({ scene, camera, renderer });

    layer.onStateChange(new Set(['players', 'npcs']), {
      players: [
        {
          sessionId: 'local',
          name: 'Me',
          color: '#22c55e',
          x: 0,
          y: 0.5,
          z: 0,
          isLocal: true,
          hp: 100,
          maxHp: 100,
          alive: true,
        },
        {
          sessionId: 'peer',
          name: 'Peer',
          color: '#3b82f6',
          x: 2,
          y: 0.5,
          z: -2,
          isLocal: false,
          hp: 65,
          maxHp: 100,
          alive: true,
        },
      ],
      npcs: [
        {
          id: 'dummy-1',
          name: 'Dummy',
          kind: 'training_dummy',
          x: -2,
          y: 0.5,
          z: -4,
          rotationY: 0,
          hp: 20,
          maxHp: 100,
          alive: true,
        },
      ],
    });

    expect(layer.getBarCount()).toBe(2);
    layer.dispose();
  });
});
