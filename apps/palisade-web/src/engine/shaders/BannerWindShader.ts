import * as THREE from 'three';
import type { MapObjectWindFlutterSpec } from '@average.dev/palisade-shared';

export interface BannerWindUniformHandle {
  readonly uTime: { value: number };
}

/**
 * Patches a `THREE.MeshStandardMaterial` via `onBeforeCompile` with a pinned-top
 * dual-frequency cloth ripple driven solely by `uTime` and instance world position
 * so every banner on a map flutters asynchronously in the wind.
 */
export function applyBannerWindShader(
  material: THREE.Material,
  spec: MapObjectWindFlutterSpec
): BannerWindUniformHandle {
  const uTime = { value: 0 };
  if (!(material instanceof THREE.MeshStandardMaterial)) {
    return { uTime };
  }

  material.side = THREE.DoubleSide;
  const amp = spec.amplitude;
  const freq = spec.frequency;
  const pinTopY = spec.pinTopY;
  const spanY = Math.max(0.1, spec.spanY);

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uTime;
    shader.uniforms.uWindAmp = { value: amp };
    shader.uniforms.uWindFreq = { value: freq };
    shader.uniforms.uPinTopY = { value: pinTopY };
    shader.uniforms.uSpanY = { value: spanY };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindAmp;
        uniform float uWindFreq;
        uniform float uPinTopY;
        uniform float uSpanY;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float _pinT = clamp((uPinTopY - position.y) / uSpanY, 0.0, 1.0);
        float _phase = 0.0;
        #ifdef USE_INSTANCING
          _phase = instanceMatrix[3].x * 0.41 + instanceMatrix[3].z * 0.57;
        #endif
        float _gust = sin(uWindTime * uWindFreq - position.y * 2.8 + _phase)
          + 0.42 * sin(uWindTime * (uWindFreq * 1.9) + position.x * 3.4 + _phase * 1.7);
        transformed.z += _gust * uWindAmp * _pinT * _pinT;`
      );
  };
  material.customProgramCacheKey = () =>
    `palisade_banner_wind_${amp.toFixed(2)}_${freq.toFixed(2)}_${pinTopY.toFixed(2)}_${spanY.toFixed(2)}`;
  material.needsUpdate = true;
  return { uTime };
}
