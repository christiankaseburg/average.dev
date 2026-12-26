import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EnvironmentLayer } from './EnvironmentLayer';

function createContext() {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
  };
}

describe('EnvironmentLayer', () => {
  it('applies default backdrop, fog, and cleans up on dispose', () => {
    const ctx = createContext();
    const layer = new EnvironmentLayer();
    layer.init(ctx);

    expect((ctx.scene.background as THREE.Color).getHexString()).toBe('18191b');
    expect((ctx.scene.fog as THREE.Fog).color.getHexString()).toBe('18191b');
    expect(ctx.scene.children.length).toBe(3);

    layer.dispose();
    expect(ctx.scene.fog).toBeNull();
    expect(ctx.scene.children.length).toBe(0);
  });

  it('applies custom neutral black/grey environment options', () => {
    const ctx = createContext();
    const layer = new EnvironmentLayer({
      backgroundColor: '#101113',
      fogColor: '#101113',
      groundLightColor: '#222428',
    });
    layer.init(ctx);

    expect((ctx.scene.background as THREE.Color).getHexString()).toBe('101113');
    expect((ctx.scene.fog as THREE.Fog).color.getHexString()).toBe('101113');
    const hemi = ctx.scene.children.find(
      (child): child is THREE.HemisphereLight => child instanceof THREE.HemisphereLight
    );
    expect(hemi?.groundColor.getHexString()).toBe('222428');

    layer.dispose();
  });
});
