import * as THREE from 'three';

export interface ShaderVfxSpawnParams {
  effectId: string;
  x: number;
  y: number;
  z: number;
  radiusMeters: number;
  windupSeconds: number;
  durationSeconds: number;
  colorPrimary?: string;
  colorSecondary?: string;
}

export interface ShaderVfxInstance {
  readonly effectId: string;
  readonly group: THREE.Group;
  /** Advances the shader effect. Returns false when expired and ready for disposal. */
  update(dtSeconds: number): boolean;
  dispose(): void;
}

export interface ShaderVfxPreset {
  readonly id: string;
  readonly label: string;
  create(params: ShaderVfxSpawnParams): ShaderVfxInstance;
}

const SEISMIC_SLAM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SEISMIC_SLAM_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uWindupRatio;
  uniform float uTime;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0) {
      discard;
    }

    float angle = atan(centered.y, centered.x);
    float windup = max(0.05, uWindupRatio);

    if (uProgress < windup) {
      // Stage 1: Telegraph ring filling inward-to-outward with pulsing border
      float t = clamp(uProgress / windup, 0.0, 1.0);
      float pulse = 0.72 + 0.28 * sin(uTime * 18.0);
      float outerRing = smoothstep(0.89, 0.94, r) * (1.0 - smoothstep(0.96, 1.0, r));
      float innerFill = smoothstep(t + 0.04, t - 0.02, r) * (0.28 + 0.22 * t);
      float fillEdge = smoothstep(t - 0.05, t, r) * (1.0 - smoothstep(t, t + 0.04, r));
      vec3 col = mix(uColorPrimary, uColorSecondary, outerRing * 0.8 + fillEdge * 0.7);
      float alpha = clamp((outerRing * 0.95 + innerFill + fillEdge * 0.85) * pulse, 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
      return;
    }

    // Stage 2: Molten seismic shockwave ring + radial crack fissures
    float impactT = clamp((uProgress - windup) / max(0.05, 1.0 - windup), 0.0, 1.0);
    float fade = pow(1.0 - impactT, 1.4);

    float waveRadius = mix(0.08, 0.96, 1.0 - pow(1.0 - impactT, 2.2));
    float waveWidth = mix(0.16, 0.06, impactT);
    float shockRing = exp(-pow((r - waveRadius) / max(0.02, waveWidth), 2.0));

    float crackNoise = noise(vec2(angle * 4.5, r * 6.0 - uTime * 0.4));
    float rays = pow(abs(sin(angle * 6.0 + crackNoise * 3.0)), 14.0);
    float cracks = rays * smoothstep(0.05, 0.25, r) * (1.0 - smoothstep(0.6, 0.98, r));

    float coreFlash = exp(-r * 3.2) * (1.0 - smoothstep(0.0, 0.35, impactT));
    float intensity = clamp(shockRing * 1.15 + cracks * 0.95 + coreFlash * 1.2, 0.0, 1.6);

    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(shockRing * 0.65 + coreFlash, 0.0, 1.0));
    float alpha = clamp(intensity * fade, 0.0, 1.0);
    gl_FragColor = vec4(col * 1.25, alpha);
  }
`;

function createSeismicSlamInstance(params: ShaderVfxSpawnParams): ShaderVfxInstance {
  const duration = Math.max(0.25, params.durationSeconds);
  const windupRatio = Math.max(0.05, Math.min(0.85, params.windupSeconds / duration));
  const diameter = Math.max(1.0, params.radiusMeters * 2);

  const uniforms = {
    uProgress: { value: 0 },
    uWindupRatio: { value: windupRatio },
    uTime: { value: 0 },
    uColorPrimary: { value: new THREE.Color(params.colorPrimary ?? '#ff5a1f') },
    uColorSecondary: { value: new THREE.Color(params.colorSecondary ?? '#fbbf24') },
  };

  const geometry = new THREE.PlaneGeometry(diameter, diameter, 1, 1);
  const material = new THREE.ShaderMaterial({
    vertexShader: SEISMIC_SLAM_VERTEX,
    fragmentShader: SEISMIC_SLAM_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const disc = new THREE.Mesh(geometry, material);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.04;
  disc.renderOrder = 10;

  const group = new THREE.Group();
  group.name = `ShaderVfx_${params.effectId}`;
  group.position.set(params.x, params.y, params.z);
  group.add(disc);

  let elapsed = 0;
  let disposed = false;

  return {
    effectId: params.effectId,
    group,
    update(dtSeconds: number): boolean {
      if (disposed) {
        return false;
      }
      elapsed += Math.max(0, dtSeconds);
      uniforms.uTime.value = elapsed;
      uniforms.uProgress.value = Math.min(1, elapsed / duration);
      return elapsed < duration;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * Extensible registry of custom GLSL Shader VFX presets used by Boss special attacks
 * in live matches and inside the Developer Studio NPC Viewer preview pedestal.
 */
export const SHADER_VFX_REGISTRY: Readonly<Record<string, ShaderVfxPreset>> = {
  boss_seismic_slam: {
    id: 'boss_seismic_slam',
    label: 'Molten Seismic Slam',
    create: createSeismicSlamInstance,
  },
};

export function createShaderVfxInstance(
  params: ShaderVfxSpawnParams
): ShaderVfxInstance {
  const preset =
    SHADER_VFX_REGISTRY[params.effectId] ?? SHADER_VFX_REGISTRY.boss_seismic_slam;
  return preset.create(params);
}
