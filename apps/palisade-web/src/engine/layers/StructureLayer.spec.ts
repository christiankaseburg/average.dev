import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { StructureDefinition, StructureSnapshot } from '@average.dev/palisade-shared';
import type { SceneContext } from '../core/SceneLayer';
import { StructureLayer } from './StructureLayer';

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

describe('StructureLayer', () => {
  it('adds, updates, removes, and disposes structures cleanly', () => {
    const ctx = createContext();
    const layer = new StructureLayer();
    layer.init(ctx);

    const root = ctx.scene.getObjectByName('StructureLayer');
    expect(root).toBeDefined();

    layer.update(0, {
      players: [],
      structures: [
        makeSnapshot({ id: 's1', structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 }),
        makeSnapshot({ id: 's2', structureId: 'pillar', x: 1.5, z: 0.5, rotationY: 0 }),
      ],
    });
    expect(layer.getStructureCount()).toBe(2);

    const s1 = ctx.scene.getObjectByName('Structure_s1');
    expect(s1?.position.x).toBe(0.5);
    expect(s1?.position.z).toBe(0.5);

    // Update position & rotation in place, remove s2
    layer.update(0, {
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
    layer.update(0, {
      players: [],
      structures: [makeSnapshot({ id: 's3', structureId: 'missing' })],
    });
    expect(layer.getStructureCount()).toBe(0);

    layer.dispose();
    expect(ctx.scene.getObjectByName('StructureLayer')).toBeUndefined();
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
    layer.update(0, {
      players: [],
      structures: [makeSnapshot({ id: 'c1', structureId: 'custom_block' })],
    });

    expect(layer.getStructureCount()).toBe(1);
    expect(ctx.scene.getObjectByName('Structure_c1')).toBeDefined();
    layer.dispose();
  });
});
