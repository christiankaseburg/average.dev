import * as THREE from 'three';
import type { NpcAction } from '@average.dev/barrowfolk-shared';

export interface GorlockGearUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
  uSparkPulse: { value: number };
  uSparkSeed: { value: number };
  uAlive: { value: number };
}

export interface EnhancedGorlockGearMaterial {
  material: THREE.MeshStandardMaterial;
  uniforms: GorlockGearUniforms;
}

const GORLOCK_GEAR_VERT_PARS = /* glsl */ `
  varying vec3 vGorlockLocalPos;
`;

const GORLOCK_GEAR_VERT_BODY = /* glsl */ `
  vGorlockLocalPos = position;
`;

const GORLOCK_GEAR_FRAG_PARS = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uSparkPulse;
  uniform float uSparkSeed;
  uniform float uAlive;

  varying vec3 vGorlockLocalPos;

  float gorlockHash31(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float gorlockNoise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(gorlockHash31(i + vec3(0.0, 0.0, 0.0)), gorlockHash31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(gorlockHash31(i + vec3(0.0, 1.0, 0.0)), gorlockHash31(i + vec3(1.0, 1.0, 0.0)), f.x),
        f.y
      ),
      mix(
        mix(gorlockHash31(i + vec3(0.0, 0.0, 1.0)), gorlockHash31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(gorlockHash31(i + vec3(0.0, 1.0, 1.0)), gorlockHash31(i + vec3(1.0, 1.0, 1.0)), f.x),
        f.y
      ),
      f.z
    );
  }
`;

const GORLOCK_GEAR_FRAG_EMISSIVE = /* glsl */ `
  if (uAlive > 0.01) {
    vec3 p = vGorlockLocalPos;
    float flowA = gorlockNoise3(p * 6.5 + vec3(uTime * 2.4, -uTime * 1.9, uTime * 1.3));
    float flowB = gorlockNoise3(p * 13.0 - vec3(uTime * 3.8, uTime * 2.7, -uTime * 2.1));
    float ridge = 1.0 - abs(flowA * 2.0 - 1.0);
    float vein = pow(clamp(ridge, 0.0, 1.0), 4.0);
    float micro = pow(clamp(1.0 - abs(flowB * 2.0 - 1.0), 0.0, 1.0), 6.0);

    // Random sharp spark hotspots jumping across gear teeth and hubs.
    vec3 sparkCell = floor(p * 9.0 + vec3(uSparkSeed * 7.1, uSparkSeed * 3.7, uSparkSeed * 5.3));
    float cellRand = gorlockHash31(sparkCell + vec3(uSparkSeed * 19.3));
    float sparkHotspot = smoothstep(0.76, 0.99, cellRand) * uSparkPulse;

    float flicker = 0.80 + 0.20 * sin(uTime * 31.0 + p.x * 11.0 + p.y * 17.0);
    vec3 cyanCol = vec3(0.22, 0.74, 0.97);
    vec3 whiteCol = vec3(0.88, 0.96, 1.0);

    float energy = (vein * 0.75 + micro * 1.15) * flicker * uIntensity;
    vec3 arcGlow = mix(cyanCol, whiteCol, clamp(micro * 1.1 + sparkHotspot, 0.0, 1.0));
    totalEmissiveRadiance += arcGlow * (energy + sparkHotspot * 3.4) * uAlive;
  }
`;

/**
 * Clones a `Gorlock_Gears` `MeshStandardMaterial` and enhances it via
 * `onBeforeCompile` with celestial cyan-white electric veins and stochastic
 * spark hotspots while keeping full PBR lighting, shadows, and WebP base map.
 */
export function enhanceGorlockGearMaterial(
  sourceMat: THREE.MeshStandardMaterial
): EnhancedGorlockGearMaterial {
  const material = sourceMat.clone();
  const uniforms: GorlockGearUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1.0 },
    uSparkPulse: { value: 0 },
    uSparkSeed: { value: 1.0 },
    uAlive: { value: 1.0 },
  };

  material.customProgramCacheKey = () => 'gorlock-gear-electric-v1';
  material.userData = {
    ...(material.userData ?? {}),
    gearFx: true,
    enhancedGorlockGear: true,
  };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uIntensity = uniforms.uIntensity;
    shader.uniforms.uSparkPulse = uniforms.uSparkPulse;
    shader.uniforms.uSparkSeed = uniforms.uSparkSeed;
    shader.uniforms.uAlive = uniforms.uAlive;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GORLOCK_GEAR_VERT_PARS}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${GORLOCK_GEAR_VERT_BODY}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GORLOCK_GEAR_FRAG_PARS}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${GORLOCK_GEAR_FRAG_EMISSIVE}`
      );
  };

  material.needsUpdate = true;
  return { material, uniforms };
}

const ARC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARC_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform vec3 uColorCore;
  uniform vec3 uColorOuter;

  varying vec2 vUv;

  float hash12(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    // vUv.x = position along arc [0..1], vUv.y = across ribbon width [0..1]
    float across = abs(vUv.y * 2.0 - 1.0);
    float core = 1.0 - smoothstep(0.0, 0.34, across);
    float halo = 1.0 - smoothstep(0.0, 1.0, across);

    float endFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
    float flicker = 0.72 + 0.28 * hash12(vec2(floor(uTime * 36.0), floor(vUv.x * 14.0)));
    float alpha = halo * endFade * flicker * uAlpha;

    if (alpha < 0.01) {
      discard;
    }

    vec3 col = mix(uColorOuter, uColorCore, pow(clamp(core, 0.0, 1.0), 1.4));
    gl_FragColor = vec4(col * (1.35 + core * 1.4), alpha);
  }
`;

/**
 * Creates a transparent additive shader material for jagged 3D lightning arcs
 * crackling between Gorlock's gears, chest clockwork core, and gauntlets.
 */
export function createGorlockArcMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ARC_VERTEX_SHADER,
    fragmentShader: ARC_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uColorCore: { value: new THREE.Color('#e0f2fe') },
      uColorOuter: { value: new THREE.Color('#38bdf8') },
    },
  });
}

export const GORLOCK_ARC_SEGMENTS = 10;

export const GORLOCK_GEAR_NODE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['gear_shoulder_outer.L', 'gear_upper.L'],
  ['gear_shoulder_outer.R', 'gear_upper.R'],
  ['gear_shoulder_outer.L', 'gear_chest_outer'],
  ['gear_shoulder_outer.R', 'gear_chest_outer'],
  ['gear_upper.L', 'gear_upper.R'],
  ['gear_chest_outer', 'gear_front_hip.L'],
  ['gear_chest_outer', 'hand.L'],
  ['gear_chest_outer', 'hand.R'],
  ['gear_lower.L', 'gear_lower.R'],
  ['gear_lower.L', 'ring_vortex_mid'],
  ['gear_lower.R', 'ring_vortex_mid'],
  ['gear_shoulder_outer.L', 'hand.L'],
  ['gear_shoulder_outer.R', 'hand.R'],
];

/**
 * Returns the next stochastic delay (seconds) before triggering a spark arc
 * based on Gorlock's active action.
 */
export function nextSparkDelaySeconds(
  action: NpcAction,
  randomValue: number
): number {
  const r = Math.max(0, Math.min(1, randomValue));
  if (action === 'attacking') return 0.05 + r * 0.11;
  if (action === 'hurt') return 0.04 + r * 0.09;
  if (action === 'walking') return 0.09 + r * 0.22;
  if (action === 'dead') return 0.45 + r * 0.65;
  return 0.14 + r * 0.34;
}

/**
 * Selects a random `(fromBone, toBone)` pair from available Gorlock nodes.
 */
export function pickGearArcPair(
  availablePairs: ReadonlyArray<readonly [string, string]>,
  randomValue: number
): readonly [string, string] | null {
  if (availablePairs.length === 0) return null;
  const clamped = Math.max(0, Math.min(0.9999, randomValue));
  const index = Math.floor(clamped * availablePairs.length);
  return availablePairs[index] ?? availablePairs[0];
}

const _dir = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3();
const _point = new THREE.Vector3();
const _refUp = new THREE.Vector3(0, 1, 0);
const _refAlt = new THREE.Vector3(1, 0, 0);

/**
 * Writes a jagged 3D lightning ribbon directly into `targetArray` (length:
 * `(segments + 1) * 2 * 3`) with zero heap allocations.
 */
export function buildJaggedArcRibbonPositions(
  start: THREE.Vector3,
  end: THREE.Vector3,
  targetArray: Float32Array,
  segments = GORLOCK_ARC_SEGMENTS,
  width = 0.045,
  jitter = 0.14,
  seed = 1
): void {
  _dir.subVectors(end, start);
  const length = _dir.length();
  if (length < 1e-4) {
    targetArray.fill(0);
    return;
  }
  _dir.divideScalar(length);

  const ref = Math.abs(_dir.dot(_refUp)) > 0.9 ? _refAlt : _refUp;
  _side.crossVectors(_dir, ref).normalize();
  _up.crossVectors(_side, _dir).normalize();

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    _point.lerpVectors(start, end, t);

    if (i > 0 && i < segments) {
      const envelope = Math.sin(t * Math.PI);
      const hA = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
      const hB = Math.sin(seed * 45.164 + i * 19.191) * 24634.6345;
      const rA = (hA - Math.floor(hA)) * 2 - 1;
      const rB = (hB - Math.floor(hB)) * 2 - 1;
      _point.addScaledVector(_side, rA * jitter * envelope);
      _point.addScaledVector(_up, rB * jitter * envelope);
    }

    const halfW = width * (0.45 + 0.55 * Math.sin(t * Math.PI));
    const offset = i * 6;
    targetArray[offset] = _point.x - _side.x * halfW;
    targetArray[offset + 1] = _point.y - _side.y * halfW;
    targetArray[offset + 2] = _point.z - _side.z * halfW;
    targetArray[offset + 3] = _point.x + _side.x * halfW;
    targetArray[offset + 4] = _point.y + _side.y * halfW;
    targetArray[offset + 5] = _point.z + _side.z * halfW;
  }
}

export function createArcRibbonGeometry(
  segments = GORLOCK_ARC_SEGMENTS
): THREE.BufferGeometry {
  const vertexCount = (segments + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    uvs[i * 4] = t;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = t;
    uvs[i * 4 + 3] = 1;

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}
