import * as THREE from 'three';

export interface GraphicsSettingsInput {
  graphicsQuality: 'low' | 'medium' | 'high';
  resolutionScale: '100' | '85' | '70';
  shadowsEnabled: boolean;
  fpsLimit?: '30' | '60' | 'uncapped';
  bloomEnabled?: boolean;
}

export interface AppliedGraphicsSettings extends GraphicsSettingsInput {
  maxFps: number | null;
  pixelRatio: number;
  shadowMapType: THREE.ShadowMapType;
  shadowMapSize: number;
  bloomEnabled: boolean;
  bloomQualityMultiplier: number;
}

/**
 * Resolves user graphics preferences into concrete renderer pixel ratio, FPS cap,
 * and shadow settings respecting coarse-pointer (mobile/touch) hardware caps.
 */
export function resolveGraphicsConfig(
  settings: GraphicsSettingsInput
): AppliedGraphicsSettings {
  const maxFps =
    settings.fpsLimit === '30'
      ? 30
      : settings.fpsLimit === 'uncapped'
        ? null
        : 60;

  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  let qualityRatioCap: number;
  if (isCoarsePointer) {
    qualityRatioCap =
      settings.graphicsQuality === 'low'
        ? 0.85
        : settings.graphicsQuality === 'medium'
          ? 1.0
          : 1.25;
  } else {
    qualityRatioCap =
      settings.graphicsQuality === 'low'
        ? 1.0
        : settings.graphicsQuality === 'medium'
          ? 1.25
          : 1.5;
  }

  const scaleFactor = Number(settings.resolutionScale) / 100;
  const safeScale = Number.isFinite(scaleFactor)
    ? Math.max(0.5, Math.min(1, scaleFactor))
    : 1;
  const deviceRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const pixelRatio = Math.max(0.75, Math.min(deviceRatio, qualityRatioCap) * safeScale);
  const shadowMapType =
    settings.graphicsQuality === 'high'
      ? THREE.PCFSoftShadowMap
      : THREE.PCFShadowMap;
  const shadowMapSize =
    settings.graphicsQuality === 'low'
      ? 512
      : settings.graphicsQuality === 'high'
        ? 2048
        : 1024;
  const userBloom = settings.bloomEnabled !== false;
  const bloomEnabled = userBloom && settings.graphicsQuality !== 'low';
  const bloomQualityMultiplier = !bloomEnabled
    ? 0
    : settings.graphicsQuality === 'high'
      ? 1.0
      : 0.7;

  return {
    ...settings,
    maxFps,
    pixelRatio,
    shadowMapType,
    shadowMapSize,
    bloomEnabled,
    bloomQualityMultiplier,
  };
}

/**
 * Applies resolved graphics configuration directly to a Three.js WebGLRenderer.
 */
export function applyRendererGraphicsConfig(
  renderer: THREE.WebGLRenderer,
  config: AppliedGraphicsSettings
): void {
  renderer.setPixelRatio(config.pixelRatio);
  renderer.shadowMap.enabled = config.shadowsEnabled;
  renderer.shadowMap.type = config.shadowMapType;
  renderer.shadowMap.needsUpdate = true;
}
