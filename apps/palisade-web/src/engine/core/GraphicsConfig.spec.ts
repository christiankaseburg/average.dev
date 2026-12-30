import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { applyRendererGraphicsConfig, resolveGraphicsConfig } from './GraphicsConfig';

describe('GraphicsConfig', () => {
  it('resolves coarse-pointer DPR caps and applies config to renderer', () => {
    const origDpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 3 });
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia;

    try {
      const cfg = resolveGraphicsConfig({
        graphicsQuality: 'low',
        resolutionScale: '100',
        shadowsEnabled: false,
        fpsLimit: '30',
      });
      expect(cfg.maxFps).toBe(30);
      expect(cfg.pixelRatio).toBe(0.85);
      expect(cfg.shadowMapSize).toBe(512);
      expect(cfg.shadowMapType).toBe(THREE.PCFShadowMap);
      expect(cfg.bloomEnabled).toBe(false);
      expect(cfg.bloomQualityMultiplier).toBe(0);

      const highCfg = resolveGraphicsConfig({
        graphicsQuality: 'high',
        resolutionScale: '100',
        shadowsEnabled: true,
        bloomEnabled: true,
        fpsLimit: '60',
      });
      expect(highCfg.shadowMapSize).toBe(2048);
      expect(highCfg.bloomEnabled).toBe(true);
      expect(highCfg.bloomQualityMultiplier).toBe(1);

      const renderer = {
        setPixelRatio: vi.fn(),
        shadowMap: { enabled: true, type: 0, needsUpdate: false },
      } as unknown as THREE.WebGLRenderer;
      applyRendererGraphicsConfig(renderer, cfg);
      expect(renderer.setPixelRatio).toHaveBeenCalledWith(0.85);
      expect(renderer.shadowMap.enabled).toBe(false);
      expect(renderer.shadowMap.needsUpdate).toBe(true);
    } finally {
      window.matchMedia = origMatchMedia;
      if (origDpr) {
        Object.defineProperty(window, 'devicePixelRatio', origDpr);
      }
    }
  });
});
