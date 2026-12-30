import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { StructureDefinition, StructureSnapshot } from '@average.dev/palisade-shared';
import type { SceneContext, WorldStateKey } from '../core/SceneLayer';
import { StructureLayer } from './StructureLayer';
import {
  HOVERED_STRUCTURE_EDGE_COLOR,
  SELECTED_STRUCTURE_EDGE_COLOR,
} from './structureMeshFactory';

const STRUCTURES_KEY = new Set<WorldStateKey>(['structures']);
const HIGHLIGHT_KEYS = new Set<WorldStateKey>(['selectedStructureId', 'hoveredStructureId']);

function createContext(): SceneContext {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
  };
}

function makeSnapshot(overrides: Partial<StructureSnapshot> = {}): StructureSnapshot {
  return {
    id: 'struct_1',
    structureId: 'wall',
    x: 0.5,
    y: 0,
    z: 0.5,
    rotationY: 0,
    ownerSessionId: 'p1',
    createdAt: 1,
    ...overrides,
  };
}

function getFirstMesh(group: THREE.Object3D | undefined): THREE.Mesh | undefined {
  let found: THREE.Mesh | undefined;
  group?.traverse((obj) => {
    if (!found && obj instanceof THREE.Mesh) {
      found = obj;
    }
  });
  return found;
}

function getFirstEdgeColor(group: THREE.Object3D | undefined): string | null {
  let hex: string | null = null;
  group?.traverse((obj) => {
    if (!hex && obj instanceof THREE.LineSegments && obj.material instanceof THREE.LineBasicMaterial) {
      hex = `#${obj.material.color.getHexString()}`;
    }
  });
  return hex;
}

describe('StructureLayer', () => {
  it('adds, updates, removes, shares GPU resources, and disposes structures cleanly', () => {
    const ctx = createContext();
    const layer = new StructureLayer();
    expect(layer.subscribedStates).toEqual([
      'structures',
      'selectedStructureId',
      'selectedStructureIds',
      'hoveredStructureId',
    ]);
    layer.init(ctx);

    const root = ctx.scene.getObjectByName('StructureLayer');
    expect(root).toBeDefined();

    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: [
        makeSnapshot({ id: 's0', structureId: 'wall', x: -0.5, z: 0.5, rotationY: 0 }),
        makeSnapshot({ id: 's1', structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 }),
        makeSnapshot({ id: 's2', structureId: 'wall', x: 1.5, z: 0.5, rotationY: 0 }),
        makeSnapshot({ id: 's3', structureId: 'wall', x: 2.5, z: 0.5, rotationY: 0 }),
      ],
    });
    expect(layer.getStructureCount()).toBe(4);

    const s1 = ctx.scene.getObjectByName('Structure_s1');
    const s2 = ctx.scene.getObjectByName('Structure_s2');
    expect(s1?.position.x).toBe(0.5);
    expect(s1?.userData.structureInstanceId).toBe('s1');

    // Two straight interior wall instances share identical geometry and material instances
    const m1 = getFirstMesh(s1);
    const m2 = getFirstMesh(s2);
    expect(m1?.geometry).toBe(m2?.geometry);
    expect(m1?.material).toBe(m2?.material);

    // Update position & rotation in place, remove s0/s2/s3
    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: [
        makeSnapshot({ id: 's1', structureId: 'wall', x: 2.5, z: -1.5, rotationY: Math.PI / 2 }),
      ],
    });
    expect(layer.getStructureCount()).toBe(1);
    expect(ctx.scene.getObjectByName('Structure_s1')?.position.x).toBe(2.5);
    expect(ctx.scene.getObjectByName('Structure_s1')?.rotation.y).toBeCloseTo(Math.PI / 2, 5);
    expect(ctx.scene.getObjectByName('Structure_s2')).toBeUndefined();

    // Unknown structure IDs are skipped safely
    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: [makeSnapshot({ id: 's4', structureId: 'missing' })],
    });
    expect(layer.getStructureCount()).toBe(0);

    layer.dispose();
    expect(ctx.scene.getObjectByName('StructureLayer')).toBeUndefined();
  });

  it('re-tiles neighboring walls into raised corners/tees/crosses, bridges wood towers, and keeps highlights', () => {
    const ctx = createContext();
    const layer = new StructureLayer();
    layer.init(ctx);

    const getMeshCount = (obj: THREE.Object3D | undefined): number => {
      let count = 0;
      obj?.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          count += 1;
        }
      });
      return count;
    };

    const getWorldBounds = (obj: THREE.Object3D | undefined): THREE.Box3 => {
      ctx.scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      if (obj) {
        box.setFromObject(obj);
      }
      return box;
    };

    // Single isolated wall (body + cap = 2 meshes)
    const isolated = [makeSnapshot({ id: 'c', structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 })];
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures: isolated });
    expect(getMeshCount(ctx.scene.getObjectByName('Structure_c'))).toBe(2);

    // Select 'c' so we verify highlight persists across re-tiling
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures: isolated,
      selectedStructureId: 'c',
      hoveredStructureId: null,
    });
    expect(getFirstEdgeColor(ctx.scene.getObjectByName('Structure_c'))).toBe(
      SELECTED_STRUCTURE_EDGE_COLOR
    );

    // Add East wall + South wall => 'c' becomes a raised corner (post shaft + post cap + 2 arms * 2 = 6 meshes, 1.64m tall)
    const cornerWalls = [
      ...isolated,
      makeSnapshot({ id: 'e', structureId: 'wall', x: 1.5, z: 0.5, rotationY: 0 }),
      makeSnapshot({ id: 's', structureId: 'wall', x: 0.5, z: 1.5, rotationY: Math.PI / 2 }),
    ];
    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: cornerWalls,
      selectedStructureId: 'c',
      hoveredStructureId: null,
    });

    const cCorner = ctx.scene.getObjectByName('Structure_c');
    expect(getMeshCount(cCorner)).toBe(6);
    expect(getFirstEdgeColor(cCorner)).toBe(SELECTED_STRUCTURE_EDGE_COLOR);

    const cBounds = getWorldBounds(cCorner);
    const eBounds = getWorldBounds(ctx.scene.getObjectByName('Structure_e'));
    const sBounds = getWorldBounds(ctx.scene.getObjectByName('Structure_s'));
    expect(cBounds.max.y).toBeCloseTo(1.64, 3);
    // East edge of corner meets West edge of east wall flush at x = 1.0
    expect(cBounds.max.x).toBeCloseTo(1.0, 2);
    expect(eBounds.min.x).toBeCloseTo(1.0, 2);
    // South edge of corner meets North edge of south wall flush at z = 1.0
    expect(cBounds.max.z).toBeCloseTo(1.0, 2);
    expect(sBounds.min.z).toBeCloseTo(1.0, 2);

    // Add West wall => 'c' becomes tee (8 meshes); add North wood_tower (3×3, ladder facing North) => 'c' becomes cross (10 meshes) and bridges 0.22m to tower
    const crossStructures = [
      ...cornerWalls,
      makeSnapshot({ id: 'w', structureId: 'wall', x: -0.5, z: 0.5, rotationY: 0 }),
      makeSnapshot({ id: 'nt', structureId: 'wood_tower', x: 0.5, z: -1.5, rotationY: Math.PI }),
    ];
    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: crossStructures,
      selectedStructureId: 'c',
      hoveredStructureId: null,
    });

    const cCross = ctx.scene.getObjectByName('Structure_c');
    expect(getMeshCount(cCross)).toBe(10);
    // North arm extends 0.22m into wood_tower cell (from z = 0.0 to z = -0.22)
    expect(getWorldBounds(cCross).min.z).toBeCloseTo(-0.22, 2);

    // Remove all neighbors => 'c' reverts to isolated 2-mesh wall
    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: isolated,
      selectedStructureId: 'c',
      hoveredStructureId: null,
    });
    expect(getMeshCount(ctx.scene.getObjectByName('Structure_c'))).toBe(2);

    layer.dispose();
  });

  it('highlights hovered/selected structures and picks instances via raycaster', () => {
    const ctx = createContext();
    const layer = new StructureLayer();
    layer.init(ctx);

    const structures = [
      makeSnapshot({ id: 'w1', structureId: 'wall', x: 0, z: 0, rotationY: 0 }),
      makeSnapshot({ id: 'w2', structureId: 'wall', x: 3, z: 0, rotationY: 0 }),
    ];
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures });

    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      hoveredStructureId: 'w1',
      selectedStructureId: 'w2',
    });

    const w1 = ctx.scene.getObjectByName('Structure_w1');
    const w2 = ctx.scene.getObjectByName('Structure_w2');
    expect(getFirstEdgeColor(w1)).toBe(HOVERED_STRUCTURE_EDGE_COLOR);
    expect(getFirstEdgeColor(w2)).toBe(SELECTED_STRUCTURE_EDGE_COLOR);

    // Selected state takes priority when same id is both hovered and selected
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      hoveredStructureId: 'w1',
      selectedStructureId: 'w1',
    });
    expect(getFirstEdgeColor(w1)).toBe(SELECTED_STRUCTURE_EDGE_COLOR);
    expect(getFirstEdgeColor(w2)).toBe('#111514');

    // Raycast directly through w2 picks 'w2'
    ctx.scene.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(3, 0.75, 5),
      new THREE.Vector3(0, 0, -1)
    );
    expect(layer.pickStructure(raycaster)).toBe('w2');

    // Raycast into empty space returns null
    const missRaycaster = new THREE.Raycaster(
      new THREE.Vector3(10, 0.75, 5),
      new THREE.Vector3(0, 0, -1)
    );
    expect(layer.pickStructure(missRaycaster)).toBeNull();

    layer.dispose();
  });

  it('supports custom structure definition resolvers for Playground testing', () => {
    const customDef: StructureDefinition = {
      id: 'custom_block',
      name: 'Custom Block',
      category: 'test',
      description: 'Custom test structure',
      gridFootprint: { widthCells: 1, depthCells: 1 },
      dimensions: { width: 0.8, height: 1.2, depth: 0.8 },
      placementMode: 'single',
      primitive: { kind: 'tower_block', primaryColor: '#445566', accentColor: '#223344' },
    };

    const ctx = createContext();
    const layer = new StructureLayer((id) => (id === 'custom_block' ? customDef : undefined));
    layer.init(ctx);
    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: [makeSnapshot({ id: 'c1', structureId: 'custom_block' })],
    });

    expect(layer.getStructureCount()).toBe(1);
    expect(ctx.scene.getObjectByName('Structure_c1')).toBeDefined();
    layer.dispose();
  });

  it('upgrades procedural fallbacks to modular GLB wall/tower models on asset load and keeps highlight outlines + picking', () => {
    const listeners = new Set<() => void>();
    const loaded = new Map<string, { w: number; h: number; d: number }>();

    const makeMockAsset = (key: string) => {
      const dims = loaded.get(key);
      if (!dims) {
        return null;
      }
      const root = new THREE.Group();
      const geo = new THREE.BoxGeometry(dims.w, dims.h, dims.d);
      const mat = new THREE.MeshStandardMaterial({ color: '#6b472a' });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = dims.h / 2;
      root.add(mesh);
      return {
        key,
        category: 'structure' as const,
        root,
        clips: [],
        clipNames: [],
        boundingBox: new THREE.Box3().setFromObject(root),
        dispose: () => {
          root.remove(mesh);
          geo.dispose();
          mat.dispose();
        },
      };
    };

    const ctx = createContext();
    const layer = new StructureLayer({
      instantiateAsset: makeMockAsset,
      subscribeAssetChanges: (cb) => {
        listeners.add(cb);
        return () => {
          listeners.delete(cb);
        };
      },
    });
    layer.init(ctx);

    const structures = [
      makeSnapshot({ id: 'ww_corner', structureId: 'wood_wall', x: 0.5, z: 0.5, rotationY: 0 }),
      makeSnapshot({ id: 'ww_east', structureId: 'wood_wall', x: 1.5, z: 0.5, rotationY: 0 }),
      makeSnapshot({ id: 'ww_south', structureId: 'wood_wall', x: 0.5, z: 1.5, rotationY: Math.PI / 2 }),
      makeSnapshot({ id: 'wt_1', structureId: 'wood_tower', x: 4.5, z: 1.5, rotationY: 0 }),
    ];

    // Before assets load, entries fall back cleanly to primitive geometry
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures });
    expect(layer.getEntryRenderKind('ww_corner')).toBe('primitive');
    expect(layer.getEntryRenderKind('wt_1')).toBe('primitive');

    // Simulate AssetManager completing preload
    loaded.set('wood_wall_straight', { w: 1.0, h: 1.9, d: 0.34 });
    loaded.set('wood_wall_arm', { w: 0.5, h: 1.9, d: 0.34 });
    loaded.set('wood_wall_post', { w: 0.48, h: 2.05, d: 0.48 });
    loaded.set('wood_tower', { w: 2.93, h: 5.5, d: 3.61 });
    for (const cb of listeners) {
      cb();
    }

    expect(layer.getEntryRenderKind('ww_corner')).toBe('model');
    expect(layer.getEntryRenderKind('ww_east')).toBe('model');
    expect(layer.getEntryRenderKind('wt_1')).toBe('model');
    // Only post, arm, and tower pieces are used by the corner + two end walls + tower layout.
    expect(layer.getInstancedBatchCount()).toBe(3);

    // Highlighting reuses the 2 shared bounding-box outlines across all model structures
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      selectedStructureId: 'wt_1',
      hoveredStructureId: 'ww_corner',
    });
    const towerOutline = ctx.scene.getObjectByName('StructureHighlight_Selected') as THREE.LineSegments | undefined;
    const wallOutline = ctx.scene.getObjectByName('StructureHighlight_Hovered') as THREE.LineSegments | undefined;
    expect(towerOutline?.visible).toBe(true);
    expect((towerOutline?.material as THREE.LineBasicMaterial).color.getHexString()).toBe(
      SELECTED_STRUCTURE_EDGE_COLOR.slice(1)
    );
    expect(wallOutline?.visible).toBe(true);
    expect((wallOutline?.material as THREE.LineBasicMaterial).color.getHexString()).toBe(
      HOVERED_STRUCTURE_EDGE_COLOR.slice(1)
    );

    // Raycast picking works on InstancedMesh batches
    ctx.scene.updateMatrixWorld(true);
    const towerRay = new THREE.Raycaster(
      new THREE.Vector3(4.5, 2.0, 6),
      new THREE.Vector3(0, 0, -1)
    );
    expect(layer.pickStructure(towerRay)).toBe('wt_1');

    // Hit flash tints instanceColor without rebuilding batches and restores after expiry
    layer.onEvent({
      type: 'evt:structure:hit',
      payload: {
        structureId: 'wt_1',
        damage: 15,
        remainingHp: 305,
        maxHp: 320,
        x: 4.5,
        y: 0,
        z: 1.5,
      },
    });
    const towerBatch = ctx.scene.getObjectByName('StructureBatch_wood_tower_0') as THREE.InstancedMesh;
    const hitColor = new THREE.Color();
    towerBatch.getColorAt(0, hitColor);
    expect(hitColor.getHexString()).not.toBe('ffffff');
    layer.onTick(0.25);
    towerBatch.getColorAt(0, hitColor);
    expect(hitColor.getHexString()).toBe('ffffff');

    layer.dispose();
  });

  it('reuses pooled InstancedMesh buffers within capacity and chunks distant structures', () => {
    const makeMockAsset = (key: string) => {
      const root = new THREE.Group();
      const geo = new THREE.BoxGeometry(2.93, 5.5, 3.61);
      const mat = new THREE.MeshStandardMaterial({ color: '#6b472a' });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 2.75;
      root.add(mesh);
      return {
        key,
        category: 'structure' as const,
        root,
        clips: [],
        clipNames: [],
        boundingBox: new THREE.Box3().setFromObject(root),
        dispose: () => {
          root.remove(mesh);
          geo.dispose();
          mat.dispose();
        },
      };
    };

    const ctx = createContext();
    const layer = new StructureLayer({
      instantiateAsset: makeMockAsset,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    const t1 = makeSnapshot({ id: 't1', structureId: 'wood_tower', x: 0, z: 0 });
    const t2 = makeSnapshot({ id: 't2', structureId: 'wood_tower', x: 5, z: 0 });
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures: [t1] });
    const firstBatch = ctx.scene.getObjectByName('StructureBatch_wood_tower_0') as THREE.InstancedMesh;
    expect(firstBatch.count).toBe(1);

    // Adding a second tower in the same chunk reuses the exact same InstancedMesh instance
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures: [t1, t2] });
    const secondBatch = ctx.scene.getObjectByName('StructureBatch_wood_tower_0') as THREE.InstancedMesh;
    expect(secondBatch).toBe(firstBatch);
    expect(secondBatch.count).toBe(2);

    // Placing a distant tower (x = 30) creates a separate spatial chunk batch
    const tFar = makeSnapshot({ id: 't_far', structureId: 'wood_tower', x: 30, z: 0 });
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures: [t1, t2, tFar] });
    expect(layer.getInstancedBatchCount()).toBe(2);
    const farBatch = ctx.scene.getObjectByName('StructureBatch_wood_tower_0_c1_0') as THREE.InstancedMesh | undefined;
    expect(farBatch?.count).toBe(1);

    // Removing the distant tower hides its pooled batch instead of reallocating center chunk
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures: [t1] });
    expect(layer.getInstancedBatchCount()).toBe(1);
    expect(ctx.scene.getObjectByName('StructureBatch_wood_tower_0')).toBe(firstBatch);
    expect(farBatch?.visible).toBe(false);
    expect(farBatch?.count).toBe(0);

    layer.dispose();
  });

  it('clears the hit-flash outline on non-instanced models when the flash ends without being hovered', () => {
    const makeGateAsset = (key: string) => {
      const root = new THREE.Group();
      const geo = new THREE.BoxGeometry(1, 2, 0.3);
      const mat = new THREE.MeshStandardMaterial({ color: '#8b5a2b' });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 1;
      root.add(mesh);
      return {
        key,
        category: 'structure' as const,
        root,
        clips: [],
        clipNames: [],
        boundingBox: new THREE.Box3().setFromObject(root),
        dispose: () => {
          root.remove(mesh);
          geo.dispose();
          mat.dispose();
        },
      };
    };

    const ctx = createContext();
    const layer = new StructureLayer({
      instantiateAsset: makeGateAsset,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    const gate = makeSnapshot({
      id: 'gate-1',
      structureId: 'wood_gate',
      x: 0.5,
      z: 0.5,
      interactionState: 'closed',
    });
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures: [gate] });

    const root = ctx.scene.getObjectByName('StructureLayer')!;
    const hoverOutline = root.children.find(
      (child) =>
        child instanceof THREE.LineSegments &&
        (child.material as THREE.LineBasicMaterial).color.getHexString() === 'ef4444'
    );
    expect(hoverOutline).toBeDefined();
    expect(hoverOutline!.visible).toBe(false);

    layer.onEvent({
      type: 'evt:structure:hit',
      payload: {
        structureId: 'gate-1',
        attackerId: 'npc-1',
        damage: 10,
        remainingHp: 190,
        maxHp: 200,
        x: 0.5,
        y: 1,
        z: 0.5,
      },
    });
    expect(hoverOutline!.visible).toBe(true);

    // Advance past hit flash duration (0.16s) -> outline must hide when not hovered
    layer.onTick(0.25);
    expect(hoverOutline!.visible).toBe(false);

    layer.dispose();
  });

  it('shows tower attack range ring with exact radius when selecting a single tower and hides otherwise', () => {
    const ctx = createContext();
    const layer = new StructureLayer();
    layer.init(ctx);

    const structures = [
      makeSnapshot({ id: 't1', structureId: 'wood_tower', x: 0.5, z: 0.5, rotationY: 0 }),
      makeSnapshot({ id: 't2', structureId: 'coastal_watchtower', x: 6.5, z: 0.5, rotationY: 0 }),
      makeSnapshot({ id: 't3', structureId: 'arcane_watchtower', x: 12.5, z: 0.5, rotationY: 0 }),
      makeSnapshot({ id: 'w1', structureId: 'wood_wall', x: -3.5, z: 0.5, rotationY: 0 }),
    ];
    layer.onStateChange(STRUCTURES_KEY, { players: [], structures });

    const ring = ctx.scene.getObjectByName('TowerAttackRangeRing');
    expect(ring).toBeDefined();
    expect(ring!.visible).toBe(false);

    // Tier 1 Watchtower -> 18m
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      selectedStructureId: 't1',
      selectedStructureIds: ['t1'],
      hoveredStructureId: null,
    });
    expect(ring!.visible).toBe(true);
    expect(ring!.scale.x).toBe(18);

    // Tier 2 Coastal Watchtower -> 22m
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      selectedStructureId: 't2',
      selectedStructureIds: ['t2'],
      hoveredStructureId: null,
    });
    expect(ring!.visible).toBe(true);
    expect(ring!.scale.x).toBe(22);

    // Tier 3 Arcane Watchtower -> 26m
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      selectedStructureId: 't3',
      selectedStructureIds: ['t3'],
      hoveredStructureId: null,
    });
    expect(ring!.visible).toBe(true);
    expect(ring!.scale.x).toBe(26);

    // Non-tower wall hides ring
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      selectedStructureId: 'w1',
      selectedStructureIds: ['w1'],
      hoveredStructureId: null,
    });
    expect(ring!.visible).toBe(false);

    // Multi-selection hides ring
    layer.onStateChange(HIGHLIGHT_KEYS, {
      players: [],
      structures,
      selectedStructureId: 't1',
      selectedStructureIds: ['t1', 't2'],
      hoveredStructureId: null,
    });
    expect(ring!.visible).toBe(false);

    layer.dispose();
  });
});
