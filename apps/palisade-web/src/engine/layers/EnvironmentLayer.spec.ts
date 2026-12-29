import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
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
    // 3 lights + sunLight.target
    expect(ctx.scene.children.length).toBe(4);
    const sun = ctx.scene.children.find(
      (child): child is THREE.DirectionalLight =>
        child instanceof THREE.DirectionalLight && child.castShadow
    );
    expect(sun?.target.parent).toBe(ctx.scene);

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

  it('snaps follow shadow target to active shadow map texel size and pauses when shadows are disabled', () => {
    const ctx = createContext();
    const layer = new EnvironmentLayer();
    layer.init(ctx);
    layer.onStateChange(new Set(['mapId']), {
      mapId: 'greek_wilderness',
      players: [],
    });

    expect(layer.isFollowShadowActive()).toBe(true);
    const sunLight = ctx.scene.children.find(
      (child): child is THREE.DirectionalLight =>
        child instanceof THREE.DirectionalLight && child.castShadow
    );
    expect(sunLight).toBeDefined();
    if (!sunLight) {
      throw new Error('Expected shadow-casting sunLight');
    }

    layer.setShadowOptions(true, 512);
    expect(sunLight.shadow.mapSize.x).toBe(512);

    const expectedTexel = (22 * 2) / 512;
    const rawX = 1.37;
    const rawZ = -2.41;
    layer.onTick(0.016, {
      mapId: 'greek_wilderness',
      players: [
        { sessionId: 'local', name: 'Hero', color: '#fff', x: rawX, y: 0.5, z: rawZ, isLocal: true },
      ],
    });

    expect(sunLight.target.position.x).toBeCloseTo(
      Math.round(rawX / expectedTexel) * expectedTexel,
      6
    );
    expect(sunLight.target.position.z).toBeCloseTo(
      Math.round(rawZ / expectedTexel) * expectedTexel,
      6
    );

    // Repeating same texel position skips redundant target.updateMatrixWorld()
    const matrixSpy = vi.spyOn(sunLight.target, 'updateMatrixWorld');
    layer.onTick(0.016, {
      mapId: 'greek_wilderness',
      players: [
        { sessionId: 'local', name: 'Hero', color: '#fff', x: rawX, y: 0.5, z: rawZ, isLocal: true },
      ],
    });
    expect(matrixSpy).not.toHaveBeenCalled();

    layer.onGraphicsSettingsChanged({
      graphicsQuality: 'low',
      resolutionScale: '100',
      shadowsEnabled: false,
      maxFps: 30,
      pixelRatio: 1,
      shadowMapType: THREE.PCFShadowMap,
      shadowMapSize: 512,
    });
    const prevX = sunLight.target.position.x;
    layer.onTick(0.016, {
      mapId: 'greek_wilderness',
      players: [
        { sessionId: 'local', name: 'Hero', color: '#fff', x: 10, y: 0.5, z: 10, isLocal: true },
      ],
    });
    expect(sunLight.target.position.x).toBe(prevX);

    layer.dispose();
  });
});
