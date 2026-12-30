import * as THREE from 'three';
import type { PlayerSkillLaunchEventPayload } from '@average.dev/palisade-shared';
import { createFootstepDustInstance } from './FootstepDustVfx';
import {
  createInfernoAscensionCastInstance,
  createInfernoAscensionImpactInstance,
} from './InfernoAscensionVfx';

export interface ShaderVfxSpawnParams {
  effectId: string;
  sessionId?: string;
  x: number;
  y: number;
  z: number;
  radiusMeters: number;
  windupSeconds: number;
  durationSeconds: number;
  colorPrimary?: string;
  colorSecondary?: string;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  aimYaw?: number;
  launchOffsetSeconds?: number;
}

export interface DynamicVfxLightState {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
  readonly intensity: number;
  readonly distance: number;
}

export interface ShaderVfxInstance {
  readonly effectId: string;
  readonly sessionId?: string;
  readonly group: THREE.Group;
  /** Advances the shader effect. Returns false when expired and ready for disposal. */
  update(dtSeconds: number): boolean;
  /** Optional dynamic light sample driven onto a single pre-allocated pooled PointLight. */
  getDynamicLightState?(): DynamicVfxLightState | null;
  /** Optional live aim update while a skill is charging before launch. */
  updateAimYaw?(aimYaw: number): void;
  /** Optional authoritative launch trigger redirecting Stage 4 comet along live aim. */
  onSkillLaunch?(payload: PlayerSkillLaunchEventPayload): void;
  dispose(): void;
}

export interface ShaderVfxPreset {
  readonly id: string;
  readonly label: string;
  create(params: ShaderVfxSpawnParams): ShaderVfxInstance;
}

let sharedUnitPlaneGeo: THREE.PlaneGeometry | null = null;

function getSharedUnitPlane(): THREE.PlaneGeometry {
  if (!sharedUnitPlaneGeo) {
    sharedUnitPlaneGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
  }
  return sharedUnitPlaneGeo;
}

const DEFAULT_VERTEX = /* glsl */ `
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

const FIRE_BURST_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0) {
      discard;
    }

    float angle = atan(centered.y, centered.x);
    float fade = pow(1.0 - uProgress, 1.6);
    float waveR = mix(0.12, 0.92, 1.0 - pow(1.0 - uProgress, 2.4));
    float ring = exp(-pow((r - waveR) / 0.14, 2.0));
    float flames = pow(0.5 + 0.5 * sin(angle * 8.0 + uTime * 14.0), 3.0) * smoothstep(0.1, 0.5, r) * (1.0 - r);
    float core = exp(-r * 3.6) * (1.0 - smoothstep(0.0, 0.55, uProgress));
    float intensity = clamp(ring * 1.1 + flames * 0.8 + core * 1.3, 0.0, 1.5);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(core + ring * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.35, clamp(intensity * fade, 0.0, 1.0));
  }
`;

const ARCANE_BURST_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0) {
      discard;
    }

    float angle = atan(centered.y, centered.x);
    float fade = pow(1.0 - uProgress, 1.35);
    float outerWave = mix(0.1, 0.95, 1.0 - pow(1.0 - uProgress, 2.0));
    float runeRing = exp(-pow((r - outerWave) / 0.09, 2.0));
    float segments = 0.65 + 0.35 * sin(angle * 10.0 - uTime * 10.0);
    float core = exp(-r * 4.2) * (1.0 - smoothstep(0.0, 0.45, uProgress));
    float intensity = clamp(runeRing * segments * 1.2 + core * 1.1, 0.0, 1.4);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(core * 0.8 + runeRing * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.2, clamp(intensity * fade, 0.0, 1.0));
  }
`;

function createDiscShaderInstance(
  params: ShaderVfxSpawnParams,
  fragmentShader: string,
  defaultPrimary: string,
  defaultSecondary: string,
  minDuration: number,
  renderOrder: number
): ShaderVfxInstance {
  const duration = Math.max(minDuration, params.durationSeconds);
  const windupRatio = Math.max(0.05, Math.min(0.85, params.windupSeconds / duration));
  const diameter = Math.max(0.6, params.radiusMeters * 2);

  const uniforms = {
    uProgress: { value: 0 },
    uWindupRatio: { value: windupRatio },
    uTime: { value: 0 },
    uColorPrimary: { value: new THREE.Color(params.colorPrimary ?? defaultPrimary) },
    uColorSecondary: { value: new THREE.Color(params.colorSecondary ?? defaultSecondary) },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: DEFAULT_VERTEX,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const disc = new THREE.Mesh(getSharedUnitPlane(), material);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.05;
  disc.scale.set(diameter, diameter, 1);
  disc.renderOrder = renderOrder;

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
      // Shared unit PlaneGeometry stays alive across instances; only dispose per-instance material.
      material.dispose();
    },
  };
}

/**
 * Extensible registry of custom GLSL Shader VFX presets used by Boss special attacks,
 * weapon/projectile impacts, and the Developer Studio preview pedestal.
 */
export const SHADER_VFX_REGISTRY: Readonly<Record<string, ShaderVfxPreset>> = {
  boss_seismic_slam: {
    id: 'boss_seismic_slam',
    label: 'Molten Seismic Slam',
    create: (params) =>
      createDiscShaderInstance(params, SEISMIC_SLAM_FRAGMENT, '#ff5a1f', '#fbbf24', 0.25, 10),
  },
  fire_arrow_burst: {
    id: 'fire_arrow_burst',
    label: 'Fire Arrow Burst',
    create: (params) =>
      createDiscShaderInstance(params, FIRE_BURST_FRAGMENT, '#ea580c', '#fde047', 0.2, 11),
  },
  arcane_orb_burst: {
    id: 'arcane_orb_burst',
    label: 'Arcane Orb Burst',
    create: (params) =>
      createDiscShaderInstance(params, ARCANE_BURST_FRAGMENT, '#38bdf8', '#e0f2fe', 0.2, 11),
  },
  inferno_ascension: {
    id: 'inferno_ascension',
    label: 'Inferno Ascension (Cast)',
    create: (params) => createInfernoAscensionCastInstance(params),
  },
  inferno_ascension_impact: {
    id: 'inferno_ascension_impact',
    label: 'Inferno Ascension (Impact)',
    create: (params) => createInfernoAscensionImpactInstance(params),
  },
  footstep_dust: {
    id: 'footstep_dust',
    label: 'Footstep Dust Puff',
    create: (params) => createFootstepDustInstance(params),
  },
};

export function createShaderVfxInstance(
  params: ShaderVfxSpawnParams
): ShaderVfxInstance {
  const preset =
    SHADER_VFX_REGISTRY[params.effectId] ?? SHADER_VFX_REGISTRY.boss_seismic_slam;
  return preset.create(params);
}

/**
 * Compiles all registered custom GLSL VFX shader programs and shared geometries
 * up front so the first cast/impact never stalls the frame with shader compilation.
 */
export function prewarmShaderVfx(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
): void {
  if (!renderer || typeof renderer.compile !== 'function') {
    return;
  }
  const warmupGroup = new THREE.Group();
  warmupGroup.name = 'ShaderVfxPrewarm';
  const tempInstances: ShaderVfxInstance[] = [];

  for (const preset of Object.values(SHADER_VFX_REGISTRY)) {
    const instance = preset.create({
      effectId: preset.id,
      x: 0,
      y: 0,
      z: 0,
      targetX: 0,
      targetY: 0.05,
      targetZ: 10,
      aimYaw: 0,
      launchOffsetSeconds: 3.15,
      radiusMeters: 4.2,
      windupSeconds: 0.5,
      durationSeconds: 4.0,
    });
    instance.group.traverse((obj) => {
      obj.visible = true;
      obj.frustumCulled = false;
    });
    warmupGroup.add(instance.group);
    tempInstances.push(instance);
  }

  scene.add(warmupGroup);
  try {
    renderer.compile(scene, camera);
  } catch {
    // Ignore mock/headless renderers that do not implement full WebGL compilation.
  } finally {
    scene.remove(warmupGroup);
    for (const instance of tempInstances) {
      instance.dispose();
    }
  }
}
