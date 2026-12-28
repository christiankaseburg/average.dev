import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLAYER_BOX_CONFIG } from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type { WorldStateKey } from '../core/SceneLayer';
import { PlayerCharacterLayer } from './PlayerCharacterLayer';

const PLAYERS_KEY = new Set<WorldStateKey>(['players']);

function createContext() {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
  };
}

function createFakeInstance(): InstantiatedModelAsset {
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.7, 0.35),
    new THREE.MeshStandardMaterial()
  );
  root.add(body);
  const idleTrack = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0.05, 0]);
  const moveTrack = new THREE.VectorKeyframeTrack('.position', [0, 0.8], [0, 0, 0, 0, 0.1, 0]);
  const attackTrack = new THREE.VectorKeyframeTrack('.position', [0, 0.6], [0, 0, 0, 0.2, 0, 0]);
  const clips = [
    new THREE.AnimationClip('Idle', 1.0, [idleTrack]),
    new THREE.AnimationClip('Move', 0.8, [moveTrack]),
    new THREE.AnimationClip('Attack', 0.6, [attackTrack]),
  ];
  return {
    key: 'character_settler',
    category: 'character',
    root,
    clips,
    clipNames: ['Idle', 'Move', 'Attack'],
    boundingBox: new THREE.Box3(
      new THREE.Vector3(-0.25, 0, -0.175),
      new THREE.Vector3(0.25, 1.7, 0.175)
    ),
    dispose: () => undefined,
  };
}

describe('PlayerCharacterLayer', () => {
  it('falls back to colored player boxes when the model is not yet cached and upgrades asynchronously', () => {
    let available = false;
    let notifyAsset: (() => void) | null = null;
    const layer = new PlayerCharacterLayer({
      instantiateAsset: () => (available ? createFakeInstance() : null),
      subscribeAssetChanges: (listener) => {
        notifyAsset = listener;
        return () => {
          notifyAsset = null;
        };
      },
    });
    const ctx = createContext();
    layer.init(ctx);

    layer.onStateChange(PLAYERS_KEY, {
      players: [
        { sessionId: 'p1', name: 'Alice', color: '#2F855A', x: 1, y: 0.5, z: -2, isLocal: true },
      ],
    });
    expect(layer.getEntryKind('p1')).toBe('box');
    expect(ctx.scene.getObjectByName('PlayerBox_p1')).toBeDefined();

    // Asset finishes loading asynchronously -> upgrades to rigged model on next tick
    available = true;
    notifyAsset?.();
    layer.onTick(0.016, {
      players: [
        { sessionId: 'p1', name: 'Alice', color: '#2F855A', x: 1, y: 0.5, z: -2, isLocal: true },
      ],
    });
    expect(layer.getEntryKind('p1')).toBe('model');
    expect(ctx.scene.getObjectByName('PlayerCharacter_p1')).toBeDefined();

    layer.dispose();
    expect(layer.getPlayerCount()).toBe(0);
    expect(ctx.scene.getObjectByName('PlayerCharacterLayer')).toBeUndefined();
  });

  it('grounds rigged characters at Y=0, interpolates remote players, and removes disconnected entries', () => {
    const ctx = createContext();
    const layer = new PlayerCharacterLayer({
      instantiateAsset: () => createFakeInstance(),
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    layer.onStateChange(PLAYERS_KEY, {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0,
          y: 0.5,
          z: 0,
          action: 'idle',
          isLocal: true,
        },
        {
          sessionId: 'remote',
          name: 'Bob',
          color: '#D69E2E',
          x: 0,
          y: 0.5,
          z: 0,
          rotationY: 0,
          action: 'move',
        },
      ],
    });

    const localGroup = ctx.scene.getObjectByName('PlayerCharacter_local');
    expect(localGroup).toBeDefined();
    expect(localGroup?.children[0].position.y).toBe(-PLAYER_BOX_CONFIG.yOffset);
    expect(localGroup?.getObjectByName('PlayerRing_local')).toBeDefined();

    const remoteGroup = ctx.scene.getObjectByName('PlayerCharacter_remote');
    expect(remoteGroup).toBeDefined();

    // Advance toward remote target and trigger attack clip on local
    layer.onTick(0.016, {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0,
          y: 0.5,
          z: 0,
          action: 'attack',
          isLocal: true,
        },
        {
          sessionId: 'remote',
          name: 'Bob',
          color: '#D69E2E',
          x: 3,
          y: 0.5,
          z: 0,
          rotationY: Math.PI / 2,
          action: 'move',
        },
      ],
    });
    expect(remoteGroup?.position.x).toBeGreaterThan(0);
    expect(remoteGroup?.position.x).toBeLessThan(3);

    // Disconnect remote player
    layer.onTick(0.016, {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0,
          y: 0.5,
          z: 0,
          action: 'idle',
          isLocal: true,
        },
      ],
    });
    expect(layer.getPlayerCount()).toBe(1);
    expect(ctx.scene.getObjectByName('PlayerCharacter_remote')).toBeUndefined();

    layer.dispose();
  });
});
