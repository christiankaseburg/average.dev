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
  if (
    key === 'weapon_sword_iron' ||
    key === 'weapon_bow_wood' ||
    key === 'hair_short_crop'
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.8, 0.1),
      new THREE.MeshStandardMaterial({
        name: key === 'hair_short_crop' ? 'Character_Hair' : undefined,
        color: '#999999',
      })
    );
    mesh.name = key;
    root.add(mesh);
    if (overrides) {
      applyModelOverrides(root, overrides);
    }
    return {
      key,
      category: 'item',
      root,
      clips: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
      dispose: () => undefined,
    };
  }
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.7, 0.35),
    new THREE.MeshStandardMaterial({ name: 'Character_Skin', color: '#DCAA82' })
  );
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.4, 0.36),
    new THREE.MeshStandardMaterial({ name: 'Character_Cloth', color: '#7A634B' })
  );
  const handR = new THREE.Object3D();
  handR.name = 'HandSocket.R';
  const handL = new THREE.Object3D();
  handL.name = 'HandSocket.L';
  const hairSocket = new THREE.Object3D();
  hairSocket.name = 'HairSocket';
  root.add(body, cloth, handR, handL, hairSocket);
  if (overrides) {
    applyModelOverrides(root, overrides);
  }

  const idleTrack = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0.05, 0]);
  const walkTrack = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0.08, 0]);
  const runTrack = new THREE.VectorKeyframeTrack('.position', [0, 0.8], [0, 0, 0, 0, 0.1, 0]);
  const punch1Track = new THREE.VectorKeyframeTrack('.position', [0, 0.6], [0, 0, 0, 0.2, 0, 0]);
  const punch2Track = new THREE.VectorKeyframeTrack('.position', [0, 0.6], [0, 0, 0, -0.2, 0, 0]);
  const sword1Track = new THREE.VectorKeyframeTrack('.position', [0, 1.2], [0, 0, 0, 0.3, 0, 0]);
  const sword2Track = new THREE.VectorKeyframeTrack('.position', [0, 0.97], [0, 0, 0, -0.3, 0, 0]);
  const bowTrack = new THREE.VectorKeyframeTrack('.position', [0, 0.87], [0, 0, 0, 0, 0, 0.2]);
  const clips = [
    new THREE.AnimationClip('Idle', 1.0, [idleTrack]),
    new THREE.AnimationClip('Walk', 1.0, [walkTrack]),
    new THREE.AnimationClip('Run', 0.8, [runTrack]),
    new THREE.AnimationClip('Attack_Punch_1', 0.6, [punch1Track]),
    new THREE.AnimationClip('Attack_Punch_2', 0.6, [punch2Track]),
    new THREE.AnimationClip('Attack_Sword_1', 1.2, [sword1Track]),
    new THREE.AnimationClip('Attack_Sword_2', 0.97, [sword2Track]),
    new THREE.AnimationClip('Attack_Bow_Shot', 0.87, [bowTrack]),
  ];
  return {
    key,
    category: 'character',
    root,
    clips,
    clipNames: clips.map((c) => c.name),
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

  it('triggers single punch and buffers a smooth 2-hit combo via evt:player:attack', () => {
    const ctx = createContext();
    const layer = new PlayerCharacterLayer({
      instantiateAsset: (key, overrides) => createFakeInstance(key, overrides),
      subscribeAssetChanges: () => () => undefined,
      getLocalCharacterOverrides: () => ({}),
    });
    layer.init(ctx);

    const idleState = {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0,
          y: 0.5,
          z: 0,
          action: 'idle' as const,
          isLocal: true,
        },
      ],
    };
    layer.onStateChange(PLAYERS_KEY, idleState);

    // Hit 1 triggered
    layer.onEvent({ type: 'evt:player:attack', sessionId: 'local' });
    // Advance past 18% of punch 1 (0.6s / 1.3x = 0.46s) and buffer Hit 2
    layer.onTick(0.15, idleState);
    layer.onEvent({ type: 'evt:player:attack', sessionId: 'local' });
    // Advance past 54% combo cancel window -> blends into Attack_Punch_2
    layer.onTick(0.15, idleState);
    // Advance past end of Hit 2 -> returns cleanly to Idle
    layer.onTick(0.3, idleState);
    layer.onTick(0.3, idleState);

    // Should also allow explicit remote comboStep === 2 without throwing
    layer.onEvent({ type: 'evt:player:attack', sessionId: 'local', comboStep: 2 });
    layer.onTick(0.05, idleState);

    layer.dispose();
  });

  it('equips sword and bow into hand sockets dynamically and plays weapon attacks while moving', () => {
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
          vx: 2.6,
          vz: 0,
          action: 'move',
          weaponStyle: 'sword',
          isLocal: true,
        },
      ],
    });

    const group = ctx.scene.getObjectByName('PlayerCharacter_local')!;
    expect(group.getObjectByName('weapon_sword_iron')).toBeDefined();
    expect(group.getObjectByName('weapon_bow_wood')).toBeUndefined();

    layer.onEvent({ type: 'evt:player:attack', sessionId: 'local', weaponStyle: 'sword' });
    layer.onTick(0.2, {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0.5,
          y: 0.5,
          z: 0,
          vx: 2.6,
          vz: 0,
          action: 'move',
          weaponStyle: 'sword',
          isLocal: true,
        },
      ],
    });

    // Switch to bow -> unmounts sword and mounts bow on HandSocket.L
    layer.onTick(0.2, {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0.8,
          y: 0.5,
          z: 0,
          vx: 0,
          vz: 0,
          action: 'idle',
          weaponStyle: 'bow',
          isLocal: true,
        },
      ],
    });
    expect(group.getObjectByName('weapon_sword_iron')).toBeUndefined();
    expect(group.getObjectByName('weapon_bow_wood')).toBeDefined();

    layer.onEvent({ type: 'evt:player:attack', sessionId: 'local', weaponStyle: 'bow' });
    layer.onTick(0.9, {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0.8,
          y: 0.5,
          z: 0,
          action: 'idle',
          weaponStyle: 'bow',
          isLocal: true,
        },
      ],
    });

    layer.dispose();
  });

  it('buffers authoritative step 2 even at progress 0 and loops 1 -> 2 -> 1 -> 2 seamlessly during hold-attack', () => {
    const ctx = createContext();
    const layer = new PlayerCharacterLayer({
      instantiateAsset: (key, overrides) => createFakeInstance(key, overrides),
      subscribeAssetChanges: () => () => undefined,
      getLocalCharacterOverrides: () => ({}),
    });
    layer.init(ctx);

    const state = {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0,
          y: 0.5,
          z: 0,
          action: 'idle' as const,
          weaponStyle: 'sword' as const,
          isLocal: true,
        },
      ],
    };
    layer.onStateChange(PLAYERS_KEY, state);

    const entry = (
      layer as unknown as {
        entries: Map<string, { animationController: { getState: () => { activeClip: string | null } } }>;
      }
    ).entries.get('local');
    expect(entry).toBeDefined();
    if (!entry) {
      return;
    }
    const activeClips: Array<string | null> = [];
    const recordClip = () => {
      const clip = entry.animationController.getState().activeClip;
      if (activeClips[activeClips.length - 1] !== clip) {
        activeClips.push(clip);
      }
    };

    // Trigger Step 1, then immediately send buffered Step 2 at progress 0 (simulating mixer lag).
    layer.onEvent({
      type: 'evt:player:attack',
      sessionId: 'local',
      weaponStyle: 'sword',
      comboStep: 1,
      buffered: false,
    });
    recordClip();
    layer.onEvent({
      type: 'evt:player:attack',
      sessionId: 'local',
      weaponStyle: 'sword',
      comboStep: 2,
      buffered: true,
    });
    // Still plays Step 1 until comboCancelProgress (0.53 * 1.2s / 1.15 = 0.553s)
    layer.onTick(0.25, state);
    recordClip();
    expect(entry.animationController.getState().activeClip).toBe('Attack_Sword_1');

    // Cross comboCancelProgress -> transitions cleanly to Attack_Sword_2
    layer.onTick(0.35, state);
    recordClip();
    expect(entry.animationController.getState().activeClip).toBe('Attack_Sword_2');

    // At ~0.75 of Step 2 (well before 0.97 idle cutoff), trigger Cycle 2 Step 1
    layer.onTick(0.62, state);
    layer.onEvent({
      type: 'evt:player:attack',
      sessionId: 'local',
      weaponStyle: 'sword',
      comboStep: 1,
      buffered: false,
    });
    recordClip();
    expect(entry.animationController.getState().activeClip).toBe('Attack_Sword_1');

    // Buffer Cycle 2 Step 2 right away and cross comboCancelProgress
    layer.onEvent({
      type: 'evt:player:attack',
      sessionId: 'local',
      weaponStyle: 'sword',
      comboStep: 2,
      buffered: true,
    });
    layer.onTick(0.6, state);
    recordClip();
    expect(entry.animationController.getState().activeClip).toBe('Attack_Sword_2');

    // Release hold -> finishes full settle and returns smoothly to Idle
    layer.onTick(0.95, state);
    recordClip();
    expect(activeClips).toEqual([
      'Attack_Sword_1',
      'Attack_Sword_2',
      'Attack_Sword_1',
      'Attack_Sword_2',
      'Idle',
    ]);

    layer.dispose();
  });

  it('does not mutate shared weapon template material emissive during combat hit flash', () => {
    const sharedWeaponMat = new THREE.MeshStandardMaterial({ color: '#888888' });
    const ctx = createContext();
    const layer = new PlayerCharacterLayer({
      instantiateAsset: (key, overrides) => {
        if (key === 'weapon_sword_iron') {
          const root = new THREE.Group();
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), sharedWeaponMat);
          mesh.name = 'weapon_sword_iron';
          root.add(mesh);
          return {
            key,
            category: 'item',
            root,
            clips: [],
            clipNames: [],
            boundingBox: new THREE.Box3(),
            dispose: () => undefined,
          };
        }
        return createFakeInstance(key, overrides);
      },
      subscribeAssetChanges: () => () => undefined,
      getLocalCharacterOverrides: () => ({}),
    });
    layer.init(ctx);
    const state = {
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0,
          y: 0.5,
          z: 0,
          action: 'idle' as const,
          weaponStyle: 'sword' as const,
          isLocal: true,
        },
      ],
    };
    layer.onStateChange(PLAYERS_KEY, state);
    layer.onEvent({
      type: 'evt:combat:hit',
      payload: {
        attackerId: 'npc-1',
        targetId: 'local',
        targetKind: 'player',
        damage: 10,
        remainingHp: 90,
        maxHp: 100,
        eliminated: false,
        hitX: 0,
        hitY: 1,
        hitZ: 0,
      },
    });
    expect(sharedWeaponMat.emissive.r).toBe(0);
    layer.onTick(0.2, state);
    expect(sharedWeaponMat.emissive.r).toBe(0);
    layer.dispose();
  });

  it('mounts saved hair cosmetics into HairSocket for the local player', () => {
    const ctx = createContext();
    const layer = new PlayerCharacterLayer({
      instantiateAsset: (key, overrides) => createFakeInstance(key, overrides),
      subscribeAssetChanges: () => () => undefined,
      getLocalCharacterOverrides: () => ({
        materialColors: { Character_Hair: '#8A3F26' },
      }),
      getLocalCharacterCosmetics: () => ({
        hairAssetKey: 'hair_short_crop',
        facialHairAssetKey: null,
      }),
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
          isLocal: true,
        },
      ],
    });
    const localGroup = ctx.scene.getObjectByName('PlayerCharacter_local')!;
    const hairMesh = localGroup.getObjectByName('hair_short_crop') as THREE.Mesh;
    expect(hairMesh).toBeDefined();
    expect(
      `#${(hairMesh.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#8A3F26');
    layer.dispose();
  });
});
