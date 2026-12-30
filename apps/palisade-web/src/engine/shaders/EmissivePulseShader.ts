import * as THREE from 'three';
import type { MapObjectEmissivePulseSpec } from '@average.dev/palisade-shared';

export interface EmissivePulseUniformHandle {
  readonly uTime: { value: number };
}

export type EmissivePulseMode = 'flame' | 'crystal';

export function resolveEmissivePulseMode(materialNameContains: string): EmissivePulseMode {
  const lower = materialNameContains.toLowerCase();
  if (
    lower.includes('flame') ||
    lower.includes('fire') ||
    lower.includes('torch') ||
    lower.includes('brazier')
  ) {
    return 'flame';
  }
  return 'crystal';
}

/**
 * Patches a `THREE.MeshStandardMaterial` via `onBeforeCompile` so instanced lamps,
 * fire statues/braziers, and crystal clusters flicker or shimmer independently
 * using a deterministic hash of each instance's world position.
 */
export function applyEmissivePulseShader(
  material: THREE.Material,
  spec: MapObjectEmissivePulseSpec
): EmissivePulseUniformHandle {
  const uTime = { value: 0 };
  if (!(material instanceof THREE.MeshStandardMaterial)) {
    return { uTime };
  }

  const mode = resolveEmissivePulseMode(spec.materialNameContains);
  const baseIntensity = spec.baseIntensity;
  const amp = spec.pulseAmplitude;
  const speed = spec.speed;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPulseTime = uTime;
    shader.uniforms.uPulseBase = { value: baseIntensity };
    shader.uniforms.uPulseAmp = { value: amp };
    shader.uniforms.uPulseSpeed = { value: speed };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPulseTime;
        uniform float uPulseSpeed;
        varying float vPulsePhase;
        varying float vPulseSpeedScale;
        varying float vPulseWorldY;
        float _pulseHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }`
      )
      .replace(
        '#include <begin_vertex>',
        mode === 'flame'
          ? `#include <begin_vertex>
        vec2 _instKey = vec2(modelMatrix[3].x, modelMatrix[3].z);
        #ifdef USE_INSTANCING
          _instKey = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
        #endif
        float _h1 = _pulseHash(_instKey);
        float _h2 = _pulseHash(_instKey + vec2(17.3, 41.7));
        vPulsePhase = _h1 * 6.2831853;
        vPulseSpeedScale = 0.78 + _h2 * 0.48;
        float _swayH = clamp(position.y, 0.0, 1.0);
        transformed.x += sin(uPulseTime * (uPulseSpeed * 1.15 * vPulseSpeedScale) + vPulsePhase) * 0.018 * _swayH;
        transformed.z += cos(uPulseTime * (uPulseSpeed * 0.92 * vPulseSpeedScale) + vPulsePhase * 1.4) * 0.018 * _swayH;
        vec4 _pwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          _pwp = instanceMatrix * _pwp;
        #endif
        vPulseWorldY = (modelMatrix * _pwp).y;`
          : `#include <begin_vertex>
        vec2 _instKey = vec2(modelMatrix[3].x, modelMatrix[3].z);
        #ifdef USE_INSTANCING
          _instKey = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
        #endif
        float _h1 = _pulseHash(_instKey);
        float _h2 = _pulseHash(_instKey + vec2(17.3, 41.7));
        vPulsePhase = _h1 * 6.2831853;
        vPulseSpeedScale = 0.78 + _h2 * 0.48;
        vec4 _pwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          _pwp = instanceMatrix * _pwp;
        #endif
        vPulseWorldY = (modelMatrix * _pwp).y;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPulseTime;
        uniform float uPulseBase;
        uniform float uPulseAmp;
        uniform float uPulseSpeed;
        varying float vPulsePhase;
        varying float vPulseSpeedScale;
        varying float vPulseWorldY;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        mode === 'flame'
          ? `#include <emissivemap_fragment>
        float _ft = uPulseTime * uPulseSpeed * vPulseSpeedScale;
        float _wave = 0.55 * sin(_ft + vPulsePhase)
          + 0.30 * sin(_ft * 2.37 + vPulsePhase * 1.9)
          + 0.15 * sin(_ft * 5.13 + vPulsePhase * 3.1);
        float _scale = max(0.15, (uPulseBase + uPulseAmp * _wave) / max(0.001, uPulseBase));
        vec3 _warmShift = mix(vec3(1.06, 0.86, 0.68), vec3(1.12, 1.05, 0.85), clamp(_wave * 0.5 + 0.5, 0.0, 1.0));
        totalEmissiveRadiance *= _scale * _warmShift;`
          : `#include <emissivemap_fragment>
        float _ct = uPulseTime * uPulseSpeed * vPulseSpeedScale;
        float _wave = 0.70 * sin(_ct + vPulsePhase)
          + 0.30 * sin(_ct * 1.618 + vPulseWorldY * 3.2 + vPulsePhase * 2.1);
        float _scale = max(0.25, (uPulseBase + uPulseAmp * _wave) / max(0.001, uPulseBase));
        vec3 _coolShift = mix(vec3(0.86, 0.96, 1.08), vec3(1.08, 1.08, 1.14), clamp(_wave * 0.5 + 0.5, 0.0, 1.0));
        totalEmissiveRadiance *= _scale * _coolShift;`
      );
  };

  material.customProgramCacheKey = () =>
    `palisade_emissive_pulse_${mode}_${baseIntensity.toFixed(2)}_${amp.toFixed(2)}_${speed.toFixed(2)}`;
  material.needsUpdate = true;
  return { uTime };
}
