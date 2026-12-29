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
    const bgBatch = scene.getObjectByName('HealthBarBatch_Bg') as THREE.InstancedMesh;
    const fillBatch = scene.getObjectByName('HealthBarBatch_Fill') as THREE.InstancedMesh;
    expect(bgBatch.count).toBe(2);
    expect(fillBatch.count).toBe(2);

    // Text label gated to remote player, NOT regular NPCs
    expect(scene.getObjectByName('HealthBarLabel_peer')).toBeDefined();
    expect(scene.getObjectByName('HealthBarLabel_dummy-1')).toBeUndefined();
    layer.dispose();
  });

  it('gates text labels to bosses, Keep, remote players, and hovered/selected structures', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const layer = new OverheadHealthBarLayer();
    layer.init({ scene, camera, renderer });

    const structures = [
      {
        id: 'keep-1',
        structureId: 'medieval_keep',
        x: 0,
        y: 0,
        z: 0,
        rotationY: 0,
        ownerSessionId: 'system',
        createdAt: 1,
        hp: 1000,
        maxHp: 1000,
      },
      {
        id: 'wall-1',
        structureId: 'wood_wall',
        x: 2,
        y: 0,
        z: 0,
        rotationY: 0,
        ownerSessionId: 'p1',
        createdAt: 2,
        hp: 100,
        maxHp: 180,
      },
      {
        id: 'wall-2',
        structureId: 'wood_wall',
        x: 3,
        y: 0,
        z: 0,
        rotationY: 0,
        ownerSessionId: 'p1',
        createdAt: 3,
        hp: 90,
        maxHp: 180,
      },
    ];
    const npcs = [
      {
        id: 'gob-1',
        name: 'Goblin Raider',
        kind: 'npc' as const,
        archetypeId: 'npc_raider_goblin',
        role: 'attacker' as const,
        x: 5,
        y: 0.5,
        z: 0,
        rotationY: 0,
        hp: 50,
        maxHp: 75,
        alive: true,
      },
      {
        id: 'boss-1',
        name: 'Minotaur Warlord',
        kind: 'npc' as const,
        archetypeId: 'npc_minotaur_boss',
        role: 'boss' as const,
        isBoss: true,
        x: 8,
        y: 0.5,
        z: 0,
        rotationY: 0,
        hp: 800,
        maxHp: 900,
        alive: true,
      },
    ];

    layer.onStateChange(new Set(['structures', 'npcs', 'hoveredStructureId']), {
      players: [],
      structures,
      npcs,
      hoveredStructureId: 'wall-2',
      selectedStructureId: null,
    });

    expect(layer.getBarCount()).toBe(5);
    expect(scene.getObjectByName('HealthBarLabel_struct_keep-1')).toBeDefined();
    expect(scene.getObjectByName('HealthBarLabel_boss-1')).toBeDefined();
    expect(scene.getObjectByName('HealthBarLabel_struct_wall-2')).toBeDefined();
    expect(scene.getObjectByName('HealthBarLabel_struct_wall-1')).toBeUndefined();
    expect(scene.getObjectByName('HealthBarLabel_gob-1')).toBeUndefined();

    // Unhovering wall-2 removes its label sprite cleanly
    layer.onStateChange(new Set(['hoveredStructureId']), {
      players: [],
      structures,
      npcs,
      hoveredStructureId: null,
      selectedStructureId: null,
    });
    expect(scene.getObjectByName('HealthBarLabel_struct_wall-2')).toBeUndefined();
    layer.dispose();
  });

  it('uses RenderPoseRegistry, caches static nameplates across HP changes, pools damage sprites, and skips idle GPU uploads', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = {} as THREE.WebGLRenderer;
    const poses = {
      registerPlayerPoseProvider: () => undefined,
      registerNpcPoseProvider: () => undefined,
      getPlayerVisualPosition: () => ({ x: 4, y: 0.5, z: 1 }),
      getPlayerSocketWorldPosition: () => null,
      getNpcVisualPosition: () => null,
    };

    const layer = new OverheadHealthBarLayer();
    layer.init({ scene, camera, renderer, poses });

    const bgBatch = scene.getObjectByName('HealthBarBatch_Bg') as THREE.InstancedMesh;
    // Empty idle frames do not increment instanceMatrix version (no GPU upload)
    const initialVersion = bgBatch.instanceMatrix.version;
    layer.onTick(0.016, { players: [] });
    expect(bgBatch.instanceMatrix.version).toBe(initialVersion);

    // Remote player with changing HP keeps identical static nameplate sprite
    layer.onStateChange(new Set(['players']), {
      players: [
        {
          sessionId: 'peer',
          name: 'Peer',
          color: '#3b82f6',
          x: 0,
          y: 0.5,
          z: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
        },
      ],
    });
    const labelSprite = scene.getObjectByName('HealthBarLabel_peer') as THREE.Sprite;
    const initialMap = labelSprite.material.map;
    layer.onStateChange(new Set(['players']), {
      players: [
        {
          sessionId: 'peer',
          name: 'Peer',
          color: '#3b82f6',
          x: 0,
          y: 0.5,
          z: 0,
          hp: 52,
          maxHp: 100,
          alive: true,
        },
      ],
    });
    expect(labelSprite.material.map).toBe(initialMap);

    layer.onEvent({
      type: 'evt:combat:hit',
      payload: {
        attackerId: 'a',
        targetId: 'peer',
        targetKind: 'player',
        damage: 15,
        remainingHp: 85,
        maxHp: 100,
        eliminated: false,
        hitX: 4,
        hitY: 1,
        hitZ: 1,
      },
    });
    layer.onTick(1.0, { players: [] });
    layer.onEvent({
      type: 'evt:combat:hit',
      payload: {
        attackerId: 'a',
        targetId: 'peer',
        targetKind: 'player',
        damage: 20,
        remainingHp: 65,
        maxHp: 100,
        eliminated: false,
        hitX: 4,
        hitY: 1,
        hitZ: 1,
      },
    });
    // Reuses pooled sprite instead of growing unboundedly
    expect(layer.getFloatingPoolSize()).toBeLessThanOrEqual(1);

    layer.dispose();
  });
});
