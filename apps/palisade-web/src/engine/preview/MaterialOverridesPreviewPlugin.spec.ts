import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { MaterialOverridesPreviewPlugin } from './MaterialOverridesPreviewPlugin';
import type { ModelPreviewContext } from './ModelPreviewEngine';

function createAsset(key: string): InstantiatedModelAsset {
  const root = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ name: 'Mat_Primary', color: '#DCAA82' });
  const matB = new THREE.MeshStandardMaterial({ name: 'Mat_Secondary', color: '#7A634B' });
  root.add(
    new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA),
    new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB)
  );
  return {
    key,
    category: 'character',
    root,
    clips: [],
    clipNames: [],
    boundingBox: new THREE.Box3(),
    dispose: () => undefined,
  };
}

describe('MaterialOverridesPreviewPlugin', () => {
  it('applies resolved overrides on asset attachment and refreshes live without reloading', () => {
    let activeAsset: InstantiatedModelAsset | null = createAsset('model_a');
    const ctx = {
      getActiveInstance: () => activeAsset,
    } as ModelPreviewContext;

    const overridesByKey: Record<string, Record<string, string>> = {
      model_a: { Mat_Primary: '#7A4B2E' },
      model_b: { Mat_Secondary: '#33486B' },
    };

    const plugin = new MaterialOverridesPreviewPlugin((key) => ({
      materialColors: overridesByKey[key],
    }));

    plugin.onAttach(ctx);
    const aPrimary = (activeAsset.root.children[0] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    expect(`#${aPrimary.color.getHexString()}`.toUpperCase()).toBe('#7A4B2E');

    // Live update without re-setting asset
    overridesByKey.model_a = { Mat_Primary: '#C68E64', Mat_Secondary: '#7E2E2B' };
    plugin.refresh();
    const aSecondary = (activeAsset.root.children[1] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    expect(`#${aPrimary.color.getHexString()}`.toUpperCase()).toBe('#C68E64');
    expect(`#${aSecondary.color.getHexString()}`.toUpperCase()).toBe('#7E2E2B');

    // Asset swap triggers resolver for new asset key
    activeAsset = createAsset('model_b');
    plugin.onAssetSet(activeAsset, ctx);
    const bSecondary = (activeAsset.root.children[1] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    expect(`#${bSecondary.color.getHexString()}`.toUpperCase()).toBe('#33486B');

    plugin.onDispose();
  });
});
