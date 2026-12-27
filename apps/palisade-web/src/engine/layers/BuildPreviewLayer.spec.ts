import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getStructureDefinition } from '@average.dev/palisade-shared';
import type { SceneContext, WorldStateKey } from '../core/SceneLayer';
import {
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
  const pillar = getStructureDefinition('pillar')!;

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
        structure: pillar,
        placements: [{ x: 3.5, z: -0.5, rotationY: Math.PI / 2, isValid: true }],
      },
    });
    expect(layer.getVisiblePreviewCount()).toBe(1);
    expect(layer.getPreviewGroupAt(0)?.name).toBe('BuildPreview_pillar');

    // Disabling preview hides pooled meshes
    layer.onStateChange(PREVIEW_KEY, { players: [], buildPreview: null });
    expect(layer.getVisiblePreviewCount()).toBe(0);
    expect(layer.getPreviewGroupAt(0)?.visible).toBe(false);

    layer.dispose();
    expect(ctx.scene.getObjectByName('BuildPreviewLayer')).toBeUndefined();
  });
});
