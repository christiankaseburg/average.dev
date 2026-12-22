import * as THREE from 'three';
import type { ResourceType } from '@average.dev/barrowfolk-shared';

const DISSOLVE_VERTEX_SHADER = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform float uShatterStrength;
  uniform float uTremorStrength;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;

  float hash31(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
  }

  void main() {
    vUv = uv;
    vLocalPos = position;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);

    vec3 displaced = position;

    // Subtle timber tremor when wood starts breaking before falling.
    if (uTremorStrength > 0.0) {
      float heightFactor = clamp(position.y * 0.28, 0.0, 1.0);
      float shake = sin(uTime * 48.0) * uTremorStrength * (1.0 - uProgress) * heightFactor;
      displaced.x += shake;
    }

    // Outward crystalline fracture expansion when stone boulders shatter.
    if (uShatterStrength > 0.0) {
      float seed = hash31(floor(position * 8.0 + 0.5));
      float burst = uProgress * uProgress * uShatterStrength * (0.45 + seed * 0.9);
      displaced += normalize(normal + vec3(0.0, 0.35, 0.0)) * burst;
      displaced.y += burst * 0.22;
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const DISSOLVE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform vec3 uBaseColor;
  uniform vec3 uEdgeColorA;
  uniform vec3 uEdgeColorB;
  uniform float uProgress;
  uniform float uEdgeWidth;
  uniform float uNoiseScale;
  uniform float uHeight;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3d(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
        f.y
      ),
      mix(
        mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
        f.y
      ),
      f.z
    );
  }

  void main() {
    float n = noise3d(vLocalPos * uNoiseScale) * 0.72 + noise3d(vLocalPos * uNoiseScale * 2.3) * 0.28;
    float heightBias = clamp(vLocalPos.y / max(uHeight, 0.2), 0.0, 1.0) * 0.35;
    float field = mix(n, 1.0 - heightBias, 0.32);
    float edge = field - uProgress * 1.18;

    if (edge < 0.0) {
      discard;
    }

    vec3 albedo = uBaseColor;
    if (uHasMap > 0.5) {
      albedo *= texture2D(uMap, vUv).rgb;
    }

    // Simple warm Mediterranean directional + hemisphere fill to match scene lighting.
    vec3 lightDir = normalize(vec3(0.55, 0.85, 0.45));
    float ndl = max(dot(normalize(vWorldNormal), lightDir), 0.0);
    float hemi = 0.45 + 0.55 * (normalize(vWorldNormal).y * 0.5 + 0.5);
    vec3 lit = albedo * (0.48 * hemi + 0.72 * ndl);

    // Glowing transformation frontier (golden-olive for timber, celestial-cyan/amber for stone).
    if (edge < uEdgeWidth) {
      float band = 1.0 - clamp(edge / max(uEdgeWidth, 0.001), 0.0, 1.0);
      vec3 glow = mix(uEdgeColorB, uEdgeColorA, band * band);
      lit = mix(lit, glow * 1.55, smoothstep(0.0, 1.0, band));
    }

    gl_FragColor = vec4(lit, 1.0);
  }
`;

const SHOCKWAVE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uProgress;
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;

  varying vec2 vUv;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 centered = vUv * 2.0 - 1.0;
    float dist = length(centered);
    float radius = mix(0.14, 0.94, 1.0 - pow(1.0 - clamp(uProgress, 0.0, 1.0), 2.2));
    float thickness = mix(0.18, 0.05, clamp(uProgress, 0.0, 1.0));
    float ring = smoothstep(radius - thickness, radius, dist) * (1.0 - smoothstep(radius, radius + thickness, dist));
    float spark = 0.85 + 0.15 * sin(atan(centered.y, centered.x) * 10.0 + uProgress * 12.0);
    float grain = 0.88 + 0.12 * hash21(floor(vUv * 28.0));
    float fade = 1.0 - smoothstep(0.15, 1.0, uProgress);
    float alpha = ring * spark * grain * fade * 0.9;

    if (alpha < 0.01) {
      discard;
    }

    vec3 col = mix(uColorOuter, uColorInner, smoothstep(radius - thickness, radius + thickness * 0.5, dist));
    gl_FragColor = vec4(col, alpha);
  }
`;

export interface ResourceDissolveOptions {
  baseMap?: THREE.Texture | null;
  baseColorHex?: string;
  height?: number;
  shatterStrength?: number;
  tremorStrength?: number;
}

export function createResourceDissolveMaterial(
  kind: ResourceType,
  options: ResourceDissolveOptions = {}
): THREE.ShaderMaterial {
  const isStone = kind === 'stone';
  const defaultColor = isStone ? '#bfb49f' : '#658644';
  const edgeA = isStone ? '#38bdf8' : '#d4f57a';
  const edgeB = isStone ? '#fbbf24' : '#f59e0b';
  const map = options.baseMap ?? null;

  return new THREE.ShaderMaterial({
    vertexShader: DISSOLVE_VERTEX_SHADER,
    fragmentShader: DISSOLVE_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uBaseColor: { value: new THREE.Color(options.baseColorHex ?? defaultColor) },
      uEdgeColorA: { value: new THREE.Color(edgeA) },
      uEdgeColorB: { value: new THREE.Color(edgeB) },
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
      uEdgeWidth: { value: isStone ? 0.16 : 0.14 },
      uNoiseScale: { value: isStone ? 3.2 : 2.1 },
      uHeight: { value: options.height ?? (isStone ? 1.45 : 4.2) },
      uShatterStrength: {
        value: options.shatterStrength ?? (isStone ? 0.42 : 0.0),
      },
      uTremorStrength: {
        value: options.tremorStrength ?? (isStone ? 0.0 : 0.08),
      },
    },
  });
}

export function createShockwaveRingMaterial(kind: ResourceType): THREE.ShaderMaterial {
  const isStone = kind === 'stone';
  return new THREE.ShaderMaterial({
    vertexShader: SHOCKWAVE_VERTEX_SHADER,
    fragmentShader: SHOCKWAVE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uProgress: { value: 0.0 },
      uColorInner: { value: new THREE.Color(isStone ? '#38bdf8' : '#d4f57a') },
      uColorOuter: { value: new THREE.Color(isStone ? '#fbbf24' : '#f59e0b') },
    },
  });
}
