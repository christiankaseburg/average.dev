import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  PLAYER_BOX_CONFIG,
  type ModelInstanceOverrides,
} from '@average.dev/palisade-shared';
import { applyModelOverrides } from '../../assets/modelOverrides';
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

function createFakeInstance(
  key = 'character_base',
  overrides?: ModelInstanceOverrides
): InstantiatedModelAsset {
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.7, 0.35),
    new THREE.MeshStandardMaterial({ name: 'Character_Skin', color: '#DCAA82' })
  );
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.4, 0.36),
    new THREE.MeshStandardMaterial({ name: 'Character_Cloth', color: '#7A634B' })
  );
  root.add(body, cloth);
  if (overrides) {
    applyModelOverrides(root, overrides);
  }

  const idleTrack = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0.05, 0]);
  const moveTrack = new THREE.VectorKeyframeTrack('.position', [0, 0.8], [0, 0, 0, 0, 0.1, 0]);
  const attackTrack = new THREE.VectorKeyframeTrack('.position', [0, 0.6], [0, 0, 0, 0.2, 0, 0]);
  const clips = [
    new THREE.AnimationClip('Idle', 1.0, [idleTrack]),
    new THREE.AnimationClip('Move', 0.8, [moveTrack]),
    new THREE.AnimationClip('Attack', 0.6, [attackTrack]),
  ];
  return {
    key,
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
  it('defers spawning until the base character asset is available and applies saved local overrides', () => {
    let available = false;
    const layer = new PlayerCharacterLayer({
      instantiateAsset: (key, overrides) =>
        available ? createFakeInstance(key, overrides) : null,
      subscribeAssetChanges: () => () => undefined,
      getLocalCharacterOverrides: () => ({
        materialColors: {
          Character_Skin: '#7A4B2E',
          Character_Cloth: '#33486B',
        },
      }),
    });
    const ctx = createContext();
    layer.init(ctx);

    layer.onStateChange(PLAYERS_KEY, {
      players: [
        {
          sessionId: 'p1',
          name: 'Alice',
          color: '#2F855A',
          x: 1,
          y: 0.5,
          z: -2,
          isLocal: true,
        },
      ],
    });
    expect(layer.getPlayerCount()).toBe(0);
    expect(ctx.scene.getObjectByName('PlayerCharacter_p1')).toBeUndefined();

    // Once asset loads, spawns base character model with saved local preferences applied
    available = true;
    layer.onTick(0.016, {
      players: [
        {
          sessionId: 'p1',
          name: 'Alice',
          color: '#2F855A',
          x: 1,
          y: 0.5,
          z: -2,
          isLocal: true,
        },
      ],
    });
    expect(layer.getPlayerCount()).toBe(1);
    const group = ctx.scene.getObjectByName('PlayerCharacter_p1');
    expect(group).toBeDefined();
    const body = group?.children[0].children[0] as THREE.Mesh;
    const cloth = group?.children[0].children[1] as THREE.Mesh;
    expect(
      `#${(body.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#7A4B2E');
    expect(
      `#${(cloth.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#33486B');

    // Explicit semantic overrides on RenderPlayerCharacter take precedence and update live
    layer.onTick(0.016, {
      players: [
        {
          sessionId: 'p1',
          name: 'Alice',
          color: '#2F855A',
          skinTone: '#4E2F1E',
          subligaculumColor: '#7E2E2B',
          x: 1,
          y: 0.5,
          z: -2,
          isLocal: true,
        },
      ],
    });
    expect(
      `#${(body.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#4E2F1E');
    expect(
      `#${(cloth.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#7E2E2B');

    layer.dispose();
    expect(layer.getPlayerCount()).toBe(0);
    expect(ctx.scene.getObjectByName('PlayerCharacterLayer')).toBeUndefined();
  });

  it('grounds rigged characters at Y=0, interpolates remote players, and removes disconnected entries', () => {
    const ctx = createContext();
    const layer = new PlayerCharacterLayer({
      instantiateAsset: (key, overrides) => createFakeInstance(key, overrides),
      subscribeAssetChanges: () => () => undefined,
      getLocalCharacterOverrides: () => ({}),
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
          skinTone: '#C68E64',
          subligaculumColor: '#3F5D46',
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
    const remoteBody = remoteGroup?.children[0].children[0] as THREE.Mesh;
    const remoteCloth = remoteGroup?.children[0].children[1] as THREE.Mesh;
    expect(
      `#${(remoteBody.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#C68E64');
    expect(
      `#${(remoteCloth.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#3F5D46');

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
