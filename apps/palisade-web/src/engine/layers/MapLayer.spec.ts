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

  it('never renders stale cross-map trees when switching to a floating island Duel map and mounts deck + floating rocks', () => {
    const ctx = createContext();
    const layer = new MapLayer({
      getLoadedAsset: () => null,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    const wilderness = getMapDefinition('greek_wilderness')!;
    const staleWildernessResources = createInitialResourceSnapshots(wilderness);
    expect(staleWildernessResources.length).toBeGreaterThan(0);

    // Deliberately pass greek_wilderness trees/boulders alongside duel_arena_sky_ruins
    layer.onStateChange(new Set(['mapId', 'resources']), {
      players: [],
      mapId: 'duel_arena_sky_ruins',
      resources: staleWildernessResources,
    });

    const stats = layer.getMapRenderStats();
    expect(stats.resourceCount).toBe(0);
    expect(stats.mapPropCount).toBeGreaterThan(0);

    const root = ctx.scene.getObjectByName('MapLayer')!;
    const objectsGroup = root.getObjectByName('MapObjectsGroup')!;
    const groundGroup = root.getObjectByName('MapGroundGroup')!;
    expect(
      objectsGroup.children.some(
        (c) => c.name.includes('tree_olive') || c.name.includes('tree_pine')
      )
    ).toBe(false);
    expect(groundGroup.getObjectByName('AncientStoneDeck_duel_arena_sky_ruins')).toBeDefined();
    expect(groundGroup.getObjectByName('FloatingRocksSystem')).toBeDefined();

    layer.onTick(0.1);
    layer.dispose();
  });

  it('mounts spinning crystal shader and light halo batch on duel_crystal_pedestal', () => {
    const ctx = createContext();
    const layer = new MapLayer({
      getLoadedAsset: () => null,
      subscribeAssetChanges: () => () => undefined,
    });
    layer.init(ctx);

    layer.onStateChange(new Set(['mapId', 'resources']), {
      players: [],
      mapId: 'duel_arena_sky_ruins',
      resources: [],
    });

    const root = ctx.scene.getObjectByName('MapLayer')!;
    const objectsGroup = root.getObjectByName('MapObjectsGroup')!;
    const pedestalBase = objectsGroup.getObjectByName(
      'MapBatch_duel_crystal_pedestal_0'
    ) as THREE.InstancedMesh;
    const pedestalCrystal = objectsGroup.getObjectByName(
      'MapBatch_duel_crystal_pedestal_1'
    ) as THREE.InstancedMesh;
    const haloGroup = objectsGroup.getObjectByName(
      'MapCrystalHalo_duel_crystal_pedestal'
    ) as THREE.Group;

    expect(pedestalBase).toBeInstanceOf(THREE.InstancedMesh);
    expect(pedestalCrystal).toBeInstanceOf(THREE.InstancedMesh);
    expect(pedestalBase.castShadow).toBe(true);
    expect(pedestalCrystal.castShadow).toBe(false);
    expect(pedestalCrystal.receiveShadow).toBe(false);
    expect(pedestalCrystal.material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(haloGroup).toBeInstanceOf(THREE.Group);

    const crystalMat = pedestalCrystal.material as THREE.ShaderMaterial;
    const haloBillboard = haloGroup.getObjectByName('CrystalHaloBillboard') as THREE.InstancedMesh;
    const haloMat = haloBillboard.material as THREE.ShaderMaterial;
    expect(haloBillboard).toBeInstanceOf(THREE.InstancedMesh);
    expect(crystalMat.uniforms.uTime.value).toBe(0);
    expect(haloMat.uniforms.uTime.value).toBe(0);

    layer.onTick(0.25);
    expect(crystalMat.uniforms.uTime.value).toBeCloseTo(0.25, 5);
    expect(haloMat.uniforms.uTime.value).toBeCloseTo(0.25, 5);

    const haloDisposeSpy = vi.spyOn(haloMat, 'dispose');
    const crystalDisposeSpy = vi.spyOn(crystalMat, 'dispose');
    layer.dispose();
    expect(haloDisposeSpy).toHaveBeenCalledTimes(1);
    expect(crystalDisposeSpy).toHaveBeenCalledTimes(1);
  });
});
