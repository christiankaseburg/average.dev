import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { ModelPreviewEngine, computeModelMetadata } from './ModelPreviewEngine';

function createStubRenderer(canvas = document.createElement('canvas')): THREE.WebGLRenderer {
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: 0 },
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
  } as unknown as THREE.WebGLRenderer;
}

function createFakeAsset(key: string, withSocket = false): InstantiatedModelAsset {
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.7, 0.35),
    new THREE.MeshStandardMaterial({ name: 'Character_Skin', color: '#DCAA82' })
  );
  body.position.y = 0.85;
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.4, 0.36),
    new THREE.MeshStandardMaterial({ name: 'Character_Cloth', color: '#7A634B' })
  );
  cloth.position.y = 0.72;
  root.add(body, cloth);
  if (withSocket) {
    const socket = new THREE.Object3D();
    socket.name = 'HandSocket.R';
    root.add(socket);
  }
  const idleTrack = new THREE.VectorKeyframeTrack('.position', [0, 1.5], [0, 0, 0, 0, 0.1, 0]);
  const attackTrack = new THREE.VectorKeyframeTrack('.position', [0, 0.5], [0, 0, 0, 0.3, 0, 0]);
  return {
    key,
    category: 'character',
    root,
    clips: [
      new THREE.AnimationClip('Idle', 1.5, [idleTrack]),
      new THREE.AnimationClip('Attack', 0.5, [attackTrack]),
    ],
    clipNames: ['Idle', 'Attack'],
    boundingBox: new THREE.Box3(
      new THREE.Vector3(-0.25, 0, -0.175),
      new THREE.Vector3(0.25, 1.7, 0.175)
    ),
    dispose: vi.fn(),
  };
}

describe('ModelPreviewEngine', () => {
  it('loads assets, discovers clips, plays/stops/loops, and attaches socket items', () => {
    const container = document.createElement('div');
    const engine = new ModelPreviewEngine({
      container,
      enableControls: false,
      rendererFactory: () => createStubRenderer(),
    });

    const primary = createFakeAsset('character_base', true);
    const pluginAttach = vi.fn();
    const pluginTick = vi.fn();
    const pluginDispose = vi.fn();
    engine.setPreviewPlugin({
      id: 'test-plugin',
      onAttach: pluginAttach,
      onTick: pluginTick,
      onDispose: pluginDispose,
    });
    expect(pluginAttach).toHaveBeenCalledTimes(1);

    engine.setAsset(primary, { cameraDistance: 3.4, showFacingArrow: true });
    expect(engine.getSnapshot().availableClips).toEqual([
      { name: 'Idle', duration: 1.5 },
      { name: 'Attack', duration: 0.5 },
    ]);
    expect(engine.getSnapshot().metadata).toEqual({
      triangles: 24,
      vertices: 48,
      dimensions: {
        width: expect.closeTo(0.5, 4),
        height: expect.closeTo(1.7, 4),
        depth: expect.closeTo(0.36, 4),
      },
      fileBytes: null,
    });

    engine.configureView({ pedestalSize: 2.4, showFacingArrow: true });

    expect(engine.playClip('Idle', true)).toBe(true);
    expect(engine.getSnapshot().activeClip).toBe('Idle');
    expect(engine.getSnapshot().isPlaying).toBe(true);
    expect(engine.getSnapshot().loop).toBe(true);

    engine.setLoop(false);
    expect(engine.getSnapshot().loop).toBe(false);

    engine.stop();
    expect(engine.getSnapshot().isPlaying).toBe(false);

    // Socket attachment (future item preview on character)
    const potion = createFakeAsset('item_potion', false);
    expect(engine.attachToSocket('HandSocket.R', potion)).toBe(true);
    expect(engine.attachToSocket('MissingSocket', potion)).toBe(false);

    engine.renderFrame(0.016);
    expect(pluginTick).toHaveBeenCalledTimes(1);

    engine.clearAttachments();
    expect(potion.dispose).toHaveBeenCalledTimes(1);

    engine.dispose();
    expect(pluginDispose).toHaveBeenCalledTimes(1);
    expect(primary.dispose).toHaveBeenCalledTimes(1);
  });

  it('invokes plugin onAssetSet lifecycle hook with active instance on asset swaps and clears', () => {
    const container = document.createElement('div');
    const engine = new ModelPreviewEngine({
      container,
      enableControls: false,
      rendererFactory: () => createStubRenderer(),
    });

    const onAssetSet = vi.fn();
    engine.setPreviewPlugin({
      id: 'asset-observer',
      onAssetSet,
    });
    expect(onAssetSet).not.toHaveBeenCalled();

    const assetA = createFakeAsset('character_base', true);
    engine.setAsset(assetA);
    expect(onAssetSet).toHaveBeenCalledTimes(1);
    expect(onAssetSet.mock.calls[0][0]).toBe(assetA);
    expect(onAssetSet.mock.calls[0][1].getActiveInstance()).toBe(assetA);
    const bounds = onAssetSet.mock.calls[0][1].getPrimaryBounds();
    expect(bounds).not.toBeNull();
    expect(bounds.min.y).toBeCloseTo(0, 4);
    expect(bounds.max.y).toBeCloseTo(1.7, 4);

    const onLateAssetSet = vi.fn();
    engine.setPreviewPlugin({
      id: 'late-plugin',
      onAssetSet: onLateAssetSet,
    });
    expect(onLateAssetSet).toHaveBeenCalledTimes(1);
    expect(onLateAssetSet.mock.calls[0][0]).toBe(assetA);

    engine.setAsset(null);
    expect(onLateAssetSet).toHaveBeenCalledTimes(2);
    expect(onLateAssetSet.mock.calls[1][0]).toBeNull();
    expect(engine.getSnapshot().metadata).toBeNull();

    const meshGroup = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1, 2, 0.5),
      new THREE.MeshBasicMaterial()
    );
    box.position.y = 1;
    meshGroup.add(box);
    expect(computeModelMetadata(meshGroup, 12345)).toEqual({
      triangles: 12,
      vertices: 24,
      dimensions: { width: 1, height: 2, depth: 0.5 },
      fileBytes: 12345,
    });
    box.geometry.dispose();
    (box.material as THREE.Material).dispose();

    engine.dispose();
  });
});
