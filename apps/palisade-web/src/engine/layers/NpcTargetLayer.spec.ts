import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { NpcTargetLayer } from './NpcTargetLayer';

function createFakeModelInstance(clipNames: string[]): InstantiatedModelAsset {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 1.5, 0.6),
    new THREE.MeshStandardMaterial({ color: '#889977' })
  );
  mesh.name = 'Body';
  root.add(mesh);
  const clips = clipNames.map(
    (name) =>
      new THREE.AnimationClip(name, 0.8, [
        new THREE.VectorKeyframeTrack('Body.position', [0, 0.4, 0.8], [0, 0, 0, 0, 0.1, 0, 0, 0, 0]),
      ])
  );
  return {
    key: 'npc_raider_goblin',
    root,
    clips,
    bytes: 1024,
    dispose: vi.fn(),
  };
}

describe('NpcTargetLayer', () => {
  it('instantiates GLB NPC models with animations, falls back to dummy for training_dummy, and upgrades on asset load', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    let assetListener: (() => void) | null = null;
    let loaded = false;

    const layer = new NpcTargetLayer({
      instantiateAsset: (key) =>
        loaded && key === 'npc_raider_goblin'
          ? createFakeModelInstance(['Idle', 'Run', 'Attack_1', 'Death'])
          : null,
      subscribeAssetChanges: (listener) => {
        assetListener = listener;
        return () => {
          assetListener = null;
        };
      },
    });

    layer.init({ scene, camera, renderer });
    layer.onStateChange(new Set(['npcs']), {
      players: [],
      mapId: 'greek_wilderness',
      npcs: [
        {
          id: 'gob-1',
          name: 'Goblin Raider',
          kind: 'npc',
          archetypeId: 'npc_raider_goblin',
          role: 'attacker',
          action: 'move',
          x: 0,
          y: 0.5,
          z: -5,
          rotationY: 0,
          hp: 75,
          maxHp: 75,
          alive: true,
        },
        {
          id: 'dummy-1',
          name: 'Dummy',
          kind: 'training_dummy',
          x: 3,
          y: 0.5,
          z: -4,
          rotationY: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
        },
      ],
    });

    expect(layer.getNpcCount()).toBe(2);
    expect(layer.getEntryRenderKind('gob-1')).toBe('dummy'); // before asset loaded
    expect(layer.getEntryRenderKind('dummy-1')).toBe('dummy');

    // Simulate asset finishing preload -> auto-upgrades goblin only
    loaded = true;
    assetListener?.();
    expect(layer.getEntryRenderKind('gob-1')).toBe('model');
    expect(layer.getEntryRenderKind('dummy-1')).toBe('dummy');

    layer.onEvent({
      type: 'evt:npc:attack',
      payload: {
        npcId: 'gob-1',
        archetypeId: 'npc_raider_goblin',
        targetId: 'player-1',
        aimYaw: 1.2,
        clipName: 'Attack_1',
      },
    });
    layer.onTick(0.05, {
      players: [],
      mapId: 'greek_wilderness',
      npcs: [
        {
          id: 'gob-1',
          name: 'Goblin Raider',
          kind: 'npc',
          archetypeId: 'npc_raider_goblin',
          role: 'attacker',
          action: 'attack',
          x: 1,
          y: 0.5,
          z: -4,
          rotationY: 1.2,
          hp: 50,
          maxHp: 75,
          alive: true,
        },
      ],
    });
    expect(layer.getNpcCount()).toBe(1);
    layer.dispose();
  });

  it('interpolates NPC positions smoothly on onTick instead of snapping on onStateChange', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new NpcTargetLayer({
      instantiateAsset: () => null,
      subscribeAssetChanges: () => () => undefined,
    });

    layer.init({ scene, camera, renderer });
    layer.onStateChange(new Set(['npcs']), {
      players: [],
      mapId: 'greek_wilderness',
      npcs: [
        {
          id: 'gob-smooth',
          name: 'Goblin Raider',
          kind: 'npc',
          archetypeId: 'npc_raider_goblin',
          role: 'attacker',
          action: 'move',
          x: 0,
          y: 0.5,
          z: 0,
          rotationY: 0,
          hp: 75,
          maxHp: 75,
          alive: true,
        },
      ],
    });

    expect(layer.getVisualPosition('gob-smooth')).toEqual({ x: 0, y: 0.5, z: 0 });

    // Server patch arrives at 20 Hz with new position 1.0m forward
    const nextState = {
      players: [],
      mapId: 'greek_wilderness',
      npcs: [
        {
          id: 'gob-smooth',
          name: 'Goblin Raider',
          kind: 'npc' as const,
          archetypeId: 'npc_raider_goblin',
          role: 'attacker' as const,
          action: 'move' as const,
          x: 0,
          y: 0.5,
          z: 1.0,
          rotationY: Math.PI / 2,
          hp: 75,
          maxHp: 75,
          alive: true,
        },
      ],
    };
    layer.onStateChange(new Set(['npcs']), nextState);
    // Must NOT snap on state change
    expect(layer.getVisualPosition('gob-smooth')?.z).toBe(0);

    // One 16ms frame advances smoothly partway toward z = 1.0
    layer.onTick(0.016, nextState);
    const mid = layer.getVisualPosition('gob-smooth')!;
    expect(mid.z).toBeGreaterThan(0.1);
    expect(mid.z).toBeLessThan(0.5);

    layer.dispose();
  });

  it('defers material cloning on model NPCs until first hit flash', () => {
    const sharedMat = new THREE.MeshStandardMaterial({ color: '#889977' });
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new NpcTargetLayer({
      instantiateAsset: () => {
        const root = new THREE.Group();
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.5, 0.6), sharedMat);
        mesh.name = 'Body';
        root.add(mesh);
        return {
          key: 'npc_raider_goblin',
          category: 'npc',
          root,
          clips: [],
          clipNames: [],
          boundingBox: new THREE.Box3(),
          dispose: () => undefined,
        };
      },
      subscribeAssetChanges: () => () => undefined,
    });

    layer.init({ scene, camera, renderer });
    layer.onStateChange(new Set(['npcs']), {
      players: [],
      mapId: 'greek_wilderness',
      npcs: [
        {
          id: 'gob-lazy',
          name: 'Goblin Raider',
          kind: 'npc',
          archetypeId: 'npc_raider_goblin',
          role: 'attacker',
          action: 'idle',
          x: 0,
          y: 0.5,
          z: 0,
          rotationY: 0,
          hp: 75,
          maxHp: 75,
          alive: true,
        },
      ],
    });

    const bodyBefore = scene.getObjectByName('NpcModel_gob-lazy')?.getObjectByName('Body') as THREE.Mesh;
    expect(bodyBefore.material).toBe(sharedMat);

    layer.onEvent({
      type: 'evt:combat:hit',
      payload: {
        attackerId: 'p1',
        targetId: 'gob-lazy',
        targetKind: 'npc',
        damage: 12,
        remainingHp: 63,
        maxHp: 75,
        eliminated: false,
        hitX: 0,
        hitY: 1,
        hitZ: 0,
      },
    });
    expect(bodyBefore.material).not.toBe(sharedMat);
    expect(sharedMat.emissive.r).toBe(0);
    layer.dispose();
  });

  it('disables castShadow on garrisoned tower archers and throttles idle animation updates', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const archerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 1.7, 0.6),
      new THREE.MeshStandardMaterial({ color: '#c4a47c' })
    );
    archerMesh.name = 'ArcherBody';
    archerMesh.castShadow = true;
    const updateSpy = vi.spyOn(THREE.AnimationMixer.prototype, 'update');

    const layer = new NpcTargetLayer({
      instantiateAsset: () => {
        const root = new THREE.Group();
        root.add(archerMesh);
        return {
          key: 'npc_tower_archer',
          category: 'npc',
          root,
          clips: [
            new THREE.AnimationClip('Idle', 1.0, [
              new THREE.VectorKeyframeTrack('ArcherBody.position', [0, 1], [0, 0, 0, 0, 0.05, 0]),
            ]),
            new THREE.AnimationClip('Attack_Bow_Shot', 0.6, [
              new THREE.VectorKeyframeTrack('ArcherBody.position', [0, 0.6], [0, 0, 0, 0, 0.1, 0]),
            ]),
          ],
          clipNames: ['Idle', 'Attack_Bow_Shot'],
          boundingBox: new THREE.Box3(),
          dispose: () => undefined,
        };
      },
      subscribeAssetChanges: () => () => undefined,
    });

    const archerState = {
      players: [],
      mapId: 'greek_wilderness',
      npcs: [
        {
          id: 'archer-1',
          name: 'Tower Archer',
          kind: 'npc' as const,
          archetypeId: 'npc_tower_archer',
          role: 'defender' as const,
          action: 'idle' as const,
          x: 0,
          y: 3.3,
          z: 0,
          rotationY: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
        },
      ],
    };

    layer.init({ scene, camera, renderer });
    layer.onStateChange(new Set(['npcs']), archerState);
    expect(archerMesh.castShadow).toBe(false);

    // Three 16ms idle frames (< 100ms total) do not step AnimationMixer
    updateSpy.mockClear();
    layer.onTick(0.016, archerState);
    layer.onTick(0.016, archerState);
    layer.onTick(0.016, archerState);
    expect(updateSpy).toHaveBeenCalledTimes(0);

    // Crossing the 100ms idle threshold steps once with accumulated dt
    layer.onTick(0.06, archerState);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // During an attack one-shot, archer animates every tick at full rate
    updateSpy.mockClear();
    layer.onEvent({
      type: 'evt:npc:attack',
      payload: {
        npcId: 'archer-1',
        archetypeId: 'npc_tower_archer',
        targetId: 'gob-1',
        aimYaw: 0.4,
        clipName: 'Attack_Bow_Shot',
      },
    });
    layer.onTick(0.016, archerState);
    layer.onTick(0.016, archerState);
    expect(updateSpy).toHaveBeenCalledTimes(2);

    updateSpy.mockRestore();
    layer.dispose();
  });
});
