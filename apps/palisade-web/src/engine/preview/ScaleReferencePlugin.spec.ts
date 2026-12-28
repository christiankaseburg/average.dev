import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type { ModelPreviewContext } from './ModelPreviewEngine';
import { ScaleReferencePlugin } from './ScaleReferencePlugin';

function createContext(primaryBounds: THREE.Box3 | null): ModelPreviewContext {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
    primaryGroup: new THREE.Group(),
    getActiveInstance: () => null,
    getPrimaryBounds: () => primaryBounds,
    getAnimationController: () => null,
  };
}

function makeMockAsset(key: string, width: number, height: number): InstantiatedModelAsset {
  const root = new THREE.Group();
  const geo = new THREE.BoxGeometry(width, height, 0.3);
  const mat = new THREE.MeshStandardMaterial({ color: '#886644' });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = height / 2;
  root.add(mesh);
  return {
    key,
    category: key === 'character_base' ? 'character' : 'structure',
    root,
    clips: [],
    clipNames: [],
    boundingBox: new THREE.Box3().setFromObject(root),
    dispose: vi.fn(() => {
      geo.dispose();
      mat.dispose();
    }),
  };
}

function collectLabelTexts(root: THREE.Object3D | undefined): string[] {
  const labels: string[] = [];
  root?.traverse((child) => {
    if (child instanceof THREE.Sprite && typeof child.userData.labelText === 'string') {
      labels.push(child.userData.labelText);
    }
  });
  return labels;
}

describe('ScaleReferencePlugin', () => {
  it('renders labeled W/H/D calipers, graduated height ruler, hero, fence, and footprint grid', () => {
    const onBoundsMeasured = vi.fn();
    const bounds = new THREE.Box3(
      new THREE.Vector3(-1.48, 0, -1.45),
      new THREE.Vector3(1.48, 5.49, 2.18)
    );
    const ctx = createContext(bounds);
    const plugin = new ScaleReferencePlugin({
      mode: 'hero_and_fence',
      footprint: { widthCells: 3, depthCells: 3 },
      onBoundsMeasured,
    });

    plugin.onAttach(ctx);
    const overlay = ctx.scene.getObjectByName('ScaleReferenceOverlay');
    expect(overlay).toBeDefined();
    expect(overlay?.getObjectByName('ScaleReferenceHero')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleReferenceFence')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleReferenceFootprint')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleDimensionWidth')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleDimensionDepth')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleReferenceRuler')).toBeDefined();
    expect(plugin.getHeroReferenceKind()).toBe('fallback');
    expect(plugin.getFenceReferenceKind()).toBe('fallback');

    const labels = collectLabelTexts(overlay);
    expect(labels).toContain('W: 2.96m');
    expect(labels).toContain('H: 5.49m');
    expect(labels).toContain('D: 3.63m');
    for (const tick of ['0m', '1m', '2m', '3m', '4m', '5m']) {
      expect(labels).toContain(tick);
    }

    expect(plugin.getLastMeasuredSize()).toEqual({
      width: expect.closeTo(2.96, 3),
      height: expect.closeTo(5.49, 3),
      depth: expect.closeTo(3.63, 3),
    });
    expect(onBoundsMeasured).toHaveBeenCalledWith(
      expect.objectContaining({
        width: expect.closeTo(2.96, 3),
        height: expect.closeTo(5.49, 3),
        depth: expect.closeTo(3.63, 3),
      })
    );

    plugin.setMode('hero');
    expect(overlay?.getObjectByName('ScaleReferenceHero')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleReferenceFence')).toBeUndefined();
    expect(overlay?.getObjectByName('ScaleDimensionWidth')).toBeUndefined();
    expect(overlay?.getObjectByName('ScaleReferenceRuler')).toBeUndefined();

    plugin.setMode('ruler');
    expect(overlay?.getObjectByName('ScaleReferenceHero')).toBeUndefined();
    expect(overlay?.getObjectByName('ScaleReferenceFootprint')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleDimensionWidth')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleDimensionDepth')).toBeDefined();
    expect(overlay?.getObjectByName('ScaleReferenceRuler')).toBeDefined();

    onBoundsMeasured.mockClear();
    plugin.setMode('off');
    expect(overlay?.children).toHaveLength(0);
    // Bounds are still measured and reported even when visual overlay is off.
    expect(onBoundsMeasured).toHaveBeenCalledTimes(1);

    plugin.onDispose(ctx);
    expect(ctx.scene.getObjectByName('ScaleReferenceOverlay')).toBeUndefined();
  });

  it('upgrades to instantiated GLB hero and fence references and disposes them cleanly', () => {
    const created: InstantiatedModelAsset[] = [];
    const ctx = createContext(
      new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 3.2, 1))
    );
    const plugin = new ScaleReferencePlugin({
      mode: 'hero_and_fence',
      footprint: { widthCells: 2, depthCells: 2 },
      instantiateAsset: (key) => {
        if (key === 'character_base') {
          const asset = makeMockAsset(key, 0.78, 1.7);
          created.push(asset);
          return asset;
        }
        if (key === 'wood_wall_straight') {
          const asset = makeMockAsset(key, 1.0, 1.9);
          created.push(asset);
          return asset;
        }
        return null;
      },
    });

    plugin.onAttach(ctx);
    expect(plugin.getHeroReferenceKind()).toBe('model');
    expect(plugin.getFenceReferenceKind()).toBe('model');
    expect(created).toHaveLength(2);

    plugin.setFootprint({ widthCells: 3, depthCells: 3 });
    expect(created[0].dispose).toHaveBeenCalledTimes(1);
    expect(created[1].dispose).toHaveBeenCalledTimes(1);

    plugin.onDispose(ctx);
    expect(created[2].dispose).toHaveBeenCalledTimes(1);
    expect(created[3].dispose).toHaveBeenCalledTimes(1);
  });
});
