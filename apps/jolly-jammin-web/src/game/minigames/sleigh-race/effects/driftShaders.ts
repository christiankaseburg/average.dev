import { SLEIGH } from '@average.dev/jolly-jammin-shared';
import { AdditiveBlending, DoubleSide, ShaderMaterial } from 'three';

export type DriftStage = 'none' | 'yellow' | 'orange' | 'blue';

/** Threshold (fraction of `SLEIGH.driftChargeSeconds`) where yellow sparks escalate to orange/magenta. */
export const DRIFT_ORANGE_RATIO = 0.45;

/** Normalized drift charge ratio (`0` when not drifting; `>= 1.0` when mini-turbo boost is ready). */
export function driftChargeRatio(driftDir: number, driftCharge: number): number {
  if (driftDir === 0) return 0;
  return Math.max(0, driftCharge / SLEIGH.driftChargeSeconds);
}

/** Discrete drift charge stage for snow spray, spark palettes, and shader tests. */
export function driftStageFor(driftDir: number, driftCharge: number): DriftStage {
  if (driftDir === 0) return 'none';
  const ratio = driftChargeRatio(driftDir, driftCharge);
  if (ratio >= 1) return 'blue';
  if (ratio >= DRIFT_ORANGE_RATIO) return 'orange';
  return 'yellow';
}

export interface DriftShaderUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
  uCharge: { value: number };
}

const SHARED_STAGE_COLOR_GLSL = /* glsl */ `
  vec3 driftStageColor(float charge, float pulse) {
    vec3 yellow = vec3(1.0, 0.89, 0.12);
    vec3 orange = vec3(1.0, 0.44, 0.05);
    vec3 hotPink = vec3(1.0, 0.18, 0.42);
    vec3 cyan = vec3(0.0, 0.83, 1.0);
    vec3 deepBlue = vec3(0.18, 0.45, 1.0);
    vec3 coreWhite = vec3(0.92, 0.99, 1.0);

    float toOrange = smoothstep(0.32, 0.62, charge);
    float toReady = smoothstep(0.93, 1.0, charge);
    vec3 warm = mix(yellow, mix(orange, hotPink, smoothstep(0.6, 0.95, charge) * 0.65), toOrange);
    vec3 electric = mix(deepBlue, cyan, 0.65 + 0.35 * pulse);
    return mix(warm, mix(electric, coreWhite, 0.25 * pulse), toReady);
  }
`;

const DRIFT_SPARK_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Rear runner spark plume shader:
 * vUv.y = 0 at runner contact tip -> 1 trailing backward.
 * vUv.x = 0..1 across width (0.5 center).
 */
const DRIFT_SPARK_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uCharge;
  varying vec2 vUv;

  float hash(float n) { return fract(sin(n) * 43758.5453123); }

  ${SHARED_STAGE_COLOR_GLSL}

  void main() {
    float ready = smoothstep(0.93, 1.0, uCharge);
    float close = smoothstep(0.38, 0.85, uCharge);
    float speed = mix(10.0, 22.0, close) + ready * 10.0;
    float pulse = 0.5 + 0.5 * sin(uTime * mix(12.0, 30.0, ready));

    // Distance from center tapers outward as the plume trails back.
    float centered = (vUv.x - 0.5) * 2.0;
    float spread = mix(0.28, 0.95, vUv.y) * (1.0 + ready * 0.25);
    float body = smoothstep(spread, spread * 0.12, abs(centered));

    // Multi-layered jagged backward-streaming spark streaks.
    float ray = floor((centered + 1.0) * 6.0);
    float flicker = hash(ray * 13.7 + floor(uTime * speed) * 2.3);
    float arcWave = sin(vUv.y * 18.0 - uTime * speed + ray * 2.1);
    float streaks = smoothstep(0.18, 0.95, arcWave * 0.5 + 0.5) * (0.55 + 0.45 * flicker);

    // Hot runner contact core near vUv.y = 0, fading smoothly toward the tail.
    float tail = pow(1.0 - vUv.y, mix(1.45, 0.9, close) - ready * 0.15);
    float core = exp(-vUv.y * 4.5) * exp(-abs(centered) * 3.8);

    vec3 baseCol = driftStageColor(uCharge, pulse);
    vec3 col = mix(baseCol, vec3(1.0, 1.0, 0.95), core * 0.85);
    float alpha = (body * tail * (0.45 + 0.75 * streaks) + core * 0.9) * uIntensity;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col * (1.1 + ready * 0.45), clamp(alpha, 0.0, 1.0));
  }
`;

const RAIL_GLOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Animated energy rail shader hugging both sleigh runners.
 * vUv.x = 0..1 along rail length (front -> back).
 * vUv.y = 0..1 across strip height/width.
 */
const RAIL_GLOW_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uCharge;
  varying vec2 vUv;

  ${SHARED_STAGE_COLOR_GLSL}

  void main() {
    float ready = smoothstep(0.93, 1.0, uCharge);
    float close = smoothstep(0.38, 0.85, uCharge);
    float scrollSpeed = mix(2.2, 5.0, close) + ready * 3.2;
    float pulse = 0.5 + 0.5 * sin(uTime * mix(10.0, 26.0, ready));

    // Soft bright tube profile across the strip with rounded ends.
    float crossEdge = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float tube = smoothstep(0.0, 0.85, crossEdge);
    float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

    // Traveling energy pulses surging backward from the front curl to the spark tail.
    float wave = fract(vUv.x * mix(2.5, 4.0, ready) - uTime * scrollSpeed);
    float surge = smoothstep(0.0, 0.25, wave) * smoothstep(0.85, 0.25, wave);
    float rim = 0.45 + 0.55 * surge;

    vec3 baseCol = driftStageColor(uCharge, pulse);
    vec3 hotCore = vec3(1.0, 1.0, 0.96);
    vec3 col = mix(baseCol, hotCore, pow(tube, 2.2) * (0.35 + 0.4 * surge));

    float strength = mix(0.65, 1.05, close) + ready * 0.4;
    float alpha = tube * endFade * rim * uIntensity * strength;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col * (1.05 + ready * 0.45), clamp(alpha, 0.0, 1.0));
  }
`;

export function createDriftSparkMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: DRIFT_SPARK_VERTEX,
    fragmentShader: DRIFT_SPARK_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uCharge: { value: 0 },
    } satisfies DriftShaderUniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    fog: false,
  });
}

export function createRailGlowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: RAIL_GLOW_VERTEX,
    fragmentShader: RAIL_GLOW_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uCharge: { value: 0 },
    } satisfies DriftShaderUniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    fog: false,
  });
}
