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
      'hoveredStructureId',
    ]);
    layer.init(ctx);

    const root = ctx.scene.getObjectByName('StructureLayer');
    expect(root).toBeDefined();

    layer.onStateChange(STRUCTURES_KEY, {
      players: [],
      structures: [
        makeSnapshot({ id: 's1', structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 }),
        makeSnapshot({ id: 's2', structureId: 'wall', x: 1.5, z: 0.5, rotationY: 0 }),
        makeSnapshot({ id: 's3', structureId: 'pillar', x: 2.5, z: 0.5, rotationY: 0 }),
      ],
    });
    expect(layer.getStructureCount()).toBe(3);

    const s1 = ctx.scene.getObjectByName('Structure_s1');
    const s2 = ctx.scene.getObjectByName('Structure_s2');
    expect(s1?.position.x).toBe(0.5);
    expect(s1?.userData.structureInstanceId).toBe('s1');

    // Two instances of the same definition share identical geometry and material instances
    const m1 = getFirstMesh(s1);
    const m2 = getFirstMesh(s2);
    expect(m1?.geometry).toBe(m2?.geometry);
    expect(m1?.material).toBe(m2?.material);

    // Update position & rotation in place, remove s2 & s3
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
});
