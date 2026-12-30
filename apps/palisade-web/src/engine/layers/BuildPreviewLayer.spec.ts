import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  WALL_CONNECTION_MASK,
  buildOccupiedCellMap,
  computeWallConnectionProfile,
  getStructureDefinition,
} from '@average.dev/palisade-shared';
import type { SceneContext, WorldStateKey } from '../core/SceneLayer';
import {
  ANCHOR_WIREFRAME_COLOR,
  BuildPreviewLayer,
  INVALID_WIREFRAME_COLOR,
  VALID_WIREFRAME_COLOR,
} from './BuildPreviewLayer';

const PREVIEW_KEY = new Set<WorldStateKey>(['buildPreview']);

function createContext(): SceneContext {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
  };
}

function getFirstMaterialColor(group: THREE.Group | undefined): string | null {
  if (!group) {
    return null;
  }
  let hex: string | null = null;
  group.traverse((obj) => {
    if (hex !== null) {
      return;
    }
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
      hex = `#${obj.material.color.getHexString()}`;
    }
  });
  return hex;
}

describe('BuildPreviewLayer', () => {
  const wall = getStructureDefinition('wall')!;
  const woodTower = getStructureDefinition('wood_tower')!;

  it('renders pooled blue/red wireframe previews for multi-segment runs and hides when inactive', () => {
    const ctx = createContext();
    const layer = new BuildPreviewLayer();
    expect(layer.subscribedStates).toEqual(['buildPreview']);
    layer.init(ctx);

    layer.onStateChange(PREVIEW_KEY, {
      players: [],
      buildPreview: {
        active: true,
        structure: wall,
        placements: [
          { x: 0.5, z: 0.5, rotationY: 0, isValid: true },
          { x: 1.5, z: 0.5, rotationY: 0, isValid: false },
          { x: 2.5, z: 0.5, rotationY: 0, isValid: true },
        ],
      },
    });

    expect(layer.getVisiblePreviewCount()).toBe(3);
    expect(getFirstMaterialColor(layer.getPreviewGroupAt(0))).toBe(VALID_WIREFRAME_COLOR);
    expect(getFirstMaterialColor(layer.getPreviewGroupAt(1))).toBe(INVALID_WIREFRAME_COLOR);
    expect(layer.getPreviewGroupAt(1)?.position.x).toBe(1.5);

    // Switching structure type rebuilds the pool cleanly
    layer.onStateChange(PREVIEW_KEY, {
      players: [],
      buildPreview: {
        active: true,
        structure: woodTower,
        placements: [{ x: 3.5, z: -0.5, rotationY: Math.PI / 2, isValid: true }],
      },
    });
    expect(layer.getVisiblePreviewCount()).toBe(1);
    expect(layer.getPreviewGroupAt(0)?.name).toBe('BuildPreview_wood_tower');

    // Disabling preview hides pooled meshes
    const pooledTowerGroup = layer.getPreviewGroupAt(0);
    layer.onStateChange(PREVIEW_KEY, { players: [], buildPreview: null });
    expect(layer.getVisiblePreviewCount()).toBe(0);
    expect(pooledTowerGroup?.visible).toBe(false);
    expect(layer.getPreviewGroupAt(0)).toBeUndefined();

    layer.dispose();
    expect(ctx.scene.getObjectByName('BuildPreviewLayer')).toBeUndefined();
  });

  it('pools mixed connected wall variants (end, straight, corner) and colors existing_anchor emerald', () => {
    const ctx = createContext();
    const layer = new BuildPreviewLayer();
    layer.init(ctx);

    const previewItems = [
      { structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 },
      { structureId: 'wall', x: 1.5, z: 0.5, rotationY: 0 },
      { structureId: 'wall', x: 2.5, z: 0.5, rotationY: 0 },
      { structureId: 'wall', x: 2.5, z: 1.5, rotationY: Math.PI / 2 },
    ];
    const cellMap = buildOccupiedCellMap(previewItems);

    layer.onStateChange(PREVIEW_KEY, {
      players: [],
      buildPreview: {
        active: true,
        structure: wall,
        placements: previewItems.map((item, idx) => ({
          x: item.x,
          z: item.z,
          rotationY: item.rotationY,
          isValid: idx !== 0,
          status: idx === 0 ? 'existing_anchor' : 'valid',
          wallConnection: computeWallConnectionProfile(item, cellMap),
        })),
      },
    });

    expect(layer.getVisiblePreviewCount()).toBe(4);
    expect(getFirstMaterialColor(layer.getPreviewGroupAt(0))).toBe(ANCHOR_WIREFRAME_COLOR);
    expect(getFirstMaterialColor(layer.getPreviewGroupAt(1))).toBe(VALID_WIREFRAME_COLOR);
    expect(getFirstMaterialColor(layer.getPreviewGroupAt(2))).toBe(VALID_WIREFRAME_COLOR);

    const cornerProfile = computeWallConnectionProfile(previewItems[2], cellMap);
    expect(cornerProfile.worldMask).toBe(
      WALL_CONNECTION_MASK.WEST | WALL_CONNECTION_MASK.SOUTH
    );
    expect(layer.getPreviewGroupAt(2)?.rotation.y).toBeCloseTo(
      cornerProfile.visualRotationY,
      5
    );

    // Corner raised post reaches 1.64m height in wireframe preview
    ctx.scene.updateMatrixWorld(true);
    const cornerBounds = new THREE.Box3().setFromObject(layer.getPreviewGroupAt(2)!);
    expect(cornerBounds.max.y).toBeCloseTo(1.64, 3);

    layer.dispose();
  });

  it('supports mixed-structure preview batches (wood_tower + wood_wall) using loaded GLB silhouettes', () => {
    const woodWall = getStructureDefinition('wood_wall')!;
    const woodTower = getStructureDefinition('wood_tower')!;
    const mockAsset = (key: string) => {
      const dims =
        key === 'wood_tower'
          ? { w: 2.93, h: 5.5, d: 3.61 }
          : key === 'wood_wall_straight'
            ? { w: 1.0, h: 1.9, d: 0.34 }
            : null;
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
    const layer = new BuildPreviewLayer({
      instantiateAsset: mockAsset,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    layer.onStateChange(PREVIEW_KEY, {
      players: [],
      buildPreview: {
        active: true,
        structure: woodWall,
        placements: [
          {
            x: 1,
            z: 1,
            rotationY: Math.PI,
            isValid: true,
            status: 'valid',
            structure: woodTower,
          },
          {
            x: 2.5,
            z: 0.5,
            rotationY: 0,
            isValid: true,
            status: 'valid',
            structure: woodWall,
          },
        ],
      },
    });

    expect(layer.getVisiblePreviewCount()).toBe(2);
    expect(layer.getPreviewGroupAt(0)?.name).toBe('BuildPreview_wood_tower');
    expect(layer.getPreviewGroupAt(1)?.name).toBe('BuildPreview_wood_wall');

    ctx.scene.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(layer.getPreviewGroupAt(0)!).max.y).toBeCloseTo(
      5.5,
      2
    );
    expect(new THREE.Box3().setFromObject(layer.getPreviewGroupAt(1)!).max.y).toBeCloseTo(
      1.9,
      2
    );

    layer.dispose();
  });

  it('does not re-instantiate GLB assets on repeated preview updates for pooled slots', () => {
    let instantiateCalls = 0;
    const mockAsset = (key: string) => {
      instantiateCalls += 1;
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
    const layer = new BuildPreviewLayer({
      instantiateAsset: mockAsset,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    for (let i = 0; i < 10; i += 1) {
      layer.onStateChange(PREVIEW_KEY, {
        players: [],
        buildPreview: {
          active: true,
          structure: woodTower,
          placements: [
            { x: i * 0.5, z: 0, rotationY: 0, isValid: true, status: 'valid', structure: woodTower },
          ],
        },
      });
    }

    expect(instantiateCalls).toBe(1);
    expect(layer.getVisiblePreviewCount()).toBe(1);
    layer.dispose();
  });

  it('displays tower attack range ring during single tower preview and hides for walls or cleared preview', () => {
    const woodTower = getStructureDefinition('wood_tower')!;
    const woodWall = getStructureDefinition('wood_wall')!;
    const ctx = createContext();
    const layer = new BuildPreviewLayer({
      instantiateAsset: () => null,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    const ring = ctx.scene.getObjectByName('TowerAttackRangeRing');
    expect(ring).toBeDefined();
    expect(ring!.visible).toBe(false);

    layer.onStateChange(PREVIEW_KEY, {
      players: [],
      buildPreview: {
        active: true,
        structure: woodTower,
        placements: [
          { x: 2.5, z: -4.5, rotationY: 0, isValid: true, status: 'valid', structure: woodTower },
        ],
      },
    });
    expect(ring!.visible).toBe(true);
    expect(ring!.scale.x).toBe(18);
    expect(ring!.position.x).toBe(2.5);
    expect(ring!.position.z).toBe(-4.5);

    // Wall preview hides range ring
    layer.onStateChange(PREVIEW_KEY, {
      players: [],
      buildPreview: {
        active: true,
        structure: woodWall,
        placements: [
          { x: 0.5, z: 0.5, rotationY: 0, isValid: true, status: 'valid', structure: woodWall },
        ],
      },
    });
    expect(ring!.visible).toBe(false);

    // Clearing preview hides range ring
    layer.onStateChange(PREVIEW_KEY, { players: [], buildPreview: null });
    expect(ring!.visible).toBe(false);
    layer.dispose();
  });
});
