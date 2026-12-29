import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  createInitialResourceSnapshots,
  getMapDefinition,
} from '@average.dev/palisade-shared';
import type { LoadedModelAsset } from '../../assets/AssetTypes';
import { MapLayer } from './MapLayer';

function createContext() {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
  };
}

describe('MapLayer', () => {
  it('renders uv_playground grid and switches dynamically to greek_wilderness with InstancedMesh batches', () => {
    const ctx = createContext();
    const loadedMap = new Map<string, LoadedModelAsset>();
    let assetListener: (() => void) | null = null;

    const layer = new MapLayer({
      getLoadedAsset: (key) => loadedMap.get(key) ?? null,
      subscribeAssetChanges: (listener) => {
        assetListener = listener;
        return () => {
          assetListener = null;
        };
      },
    });
    layer.init(ctx);

    layer.onStateChange(new Set(['mapId']), {
      players: [],
      mapId: 'uv_playground',
    });
    expect(layer.getActiveMapId()).toBe('uv_playground');
    expect(layer.getMapRenderStats().mapPropCount).toBe(0);

    const wilderness = getMapDefinition('greek_wilderness')!;
    const resources = createInitialResourceSnapshots(wilderness);
    layer.onStateChange(new Set(['mapId', 'resources']), {
      players: [],
      mapId: 'greek_wilderness',
      resources,
    });
    expect(layer.getActiveMapId()).toBe('greek_wilderness');
    const stats = layer.getMapRenderStats();
    expect(stats.mapPropCount).toBe(wilderness.props.length);
    expect(stats.resourceCount).toBe(wilderness.resources.length);
    expect(stats.instancedBatchCount).toBeGreaterThan(0);

    const root = ctx.scene.getObjectByName('MapLayer')!;
    const groundGroup = root.getObjectByName('MapGroundGroup')!;
    const objectsGroup = root.getObjectByName('MapObjectsGroup')!;
    const grid = groundGroup.getObjectByName('TerrainBuildGridOverlay')!;
    const initialTerrainMesh = groundGroup.getObjectByName('TerrainGround_greek_wilderness')!;
    expect(grid.visible).toBe(false);

    layer.onStateChange(new Set(['showBuildGrid']), {
      players: [],
      mapId: 'greek_wilderness',
      resources,
      showBuildGrid: true,
    });
    expect(grid.visible).toBe(true);

    // Simulate a GLB asset arriving and confirm live upgrade runs WITHOUT rebuilding ground texture
    const mockGeo = new THREE.BoxGeometry(1, 2, 1);
    const mockMat = new THREE.MeshStandardMaterial({ color: '#556b34' });
    const mockScene = new THREE.Group();
    mockScene.add(new THREE.Mesh(mockGeo, mockMat));
    loadedMap.set('tree_olive', {
      key: 'tree_olive',
      category: 'map',
      scene: mockScene,
      animations: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
    });
    assetListener?.();
    expect(layer.getMapRenderStats().instancedBatchCount).toBeGreaterThan(0);
    expect(groundGroup.getObjectByName('TerrainGround_greek_wilderness')).toBe(
      initialTerrainMesh
    );

    // Depleting a resource swaps its batch cleanly WITHOUT rebuilding ground texture
    const depletedResources = resources.map((r, idx) =>
      idx === 0 ? { ...r, remaining: 0 } : r
    );
    layer.onStateChange(new Set(['resources']), {
      players: [],
      mapId: 'greek_wilderness',
      resources: depletedResources,
    });
    const hasStumpBatch = objectsGroup.children.some((child) =>
      child.name.startsWith('MapBatch_tree_stump_')
    );
    expect(hasStumpBatch).toBe(true);
    expect(groundGroup.getObjectByName('TerrainGround_greek_wilderness')).toBe(
      initialTerrainMesh
    );

    layer.dispose();
    expect(ctx.scene.children.length).toBe(0);
    mockGeo.dispose();
    mockMat.dispose();
  });

  it('unsubscribes from asset changes on dispose', () => {
    const unsub = vi.fn();
    const layer = new MapLayer({
      getLoadedAsset: () => null,
      subscribeAssetChanges: () => unsub,
    });
    layer.init(createContext());
    layer.dispose();
    expect(unsub).toHaveBeenCalledTimes(1);
  });

  it('disposes InstancedMesh buffers when clearing or disposing the map', () => {
    const ctx = createContext();
    const layer = new MapLayer({
      getLoadedAsset: () => null,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    const wilderness = getMapDefinition('greek_wilderness')!;
    const resources = createInitialResourceSnapshots(wilderness);
    layer.onStateChange(new Set(['mapId', 'resources']), {
      players: [],
      mapId: 'greek_wilderness',
      resources,
    });

    const root = ctx.scene.getObjectByName('MapLayer')!;
    const objectsGroup = root.getObjectByName('MapObjectsGroup')!;
    const instancedMeshes = objectsGroup.children.filter(
      (child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh
    );
    expect(instancedMeshes.length).toBeGreaterThan(0);
    const spies = instancedMeshes.map((mesh) => vi.spyOn(mesh, 'dispose'));

    layer.dispose();
    for (const spy of spies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
  });
});
