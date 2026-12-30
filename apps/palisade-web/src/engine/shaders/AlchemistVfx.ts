import * as THREE from 'three';
import type {
  DynamicVfxLightState,
  ShaderVfxInstance,
  ShaderVfxSpawnParams,
} from './ShaderVfxRegistry';

const DEFAULT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalDir;
  void main() {
    vUv = uv;
    vNormalDir = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLASK_CAST_GROUND_FRAGMENT = /* glsl */ `
  uniform float uProgress;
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
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 c = (vUv - 0.5) * 2.0;
    float r = length(c);
    if (r > 1.0) {
      discard;
    }

    float angle = atan(c.y, c.x);
    float fade = pow(1.0 - uProgress, 1.35);
    float expandR = mix(0.22, 0.94, 1.0 - pow(1.0 - uProgress, 2.2));
    float outerRing = exp(-pow((r - expandR) / 0.1, 2.0));
    float innerRing = exp(-pow((r - expandR * 0.62) / 0.07, 2.0));
    float runeSegs = 0.55 + 0.45 * sin(angle * 6.0 - uTime * 9.0);
    float swirl = noise(vec2(angle * 3.0 + uTime * 3.2, r * 5.0 - uTime * 2.0));
    float core = exp(-r * 3.6) * (1.0 - smoothstep(0.0, 0.55, uProgress));

    float energy = clamp(outerRing * runeSegs * 1.2 + innerRing * (0.6 + swirl * 0.7) + core * 1.2, 0.0, 1.5);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(innerRing * 0.7 + swirl * 0.45 + outerRing * 0.25, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.3, clamp(energy * fade, 0.0, 1.0));
  }
`;

const ALCHEMIST_ORB_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  varying vec3 vNormalDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float boil = noise(vUv * 8.0 + vec2(uTime * 3.6, -uTime * 4.8));
    float rim = pow(1.0 - abs(vNormalDir.z), 1.6);
    float fade = pow(1.0 - uProgress, 1.45);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(boil * 0.8 + rim * 0.5, 0.0, 1.0));
    float alpha = clamp((0.5 + boil * 0.45 + rim * 0.55) * fade, 0.0, 0.95);
    if (alpha < 0.03) {
      discard;
    }
    gl_FragColor = vec4(col * (1.25 + rim * 0.6), alpha);
  }
`;

const PLAGUE_NOVA_GROUND_FRAGMENT = /* glsl */ `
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
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 c = (vUv - 0.5) * 2.0;
    float r = length(c);
    if (r > 1.0) {
      discard;
    }

    float angle = atan(c.y, c.x);
    float windup = max(0.08, uWindupRatio);

    if (uProgress < windup) {
      float t = clamp(uProgress / windup, 0.0, 1.0);
      float pulse = 0.72 + 0.28 * sin(uTime * 16.0);
      float outerRing = smoothstep(0.86, 0.92, r) * (1.0 - smoothstep(0.96, 1.0, r));
      float chargeRing = exp(-pow((r - mix(0.92, 0.14, t)) / 0.09, 2.0));
      float sigil = pow(abs(sin(angle * 5.0 + uTime * 3.0)), 6.0) * smoothstep(0.15, 0.85, r) * (1.0 - smoothstep(0.85, 0.95, r));
      float innerGlow = smoothstep(0.92, 0.0, r) * (0.18 + 0.28 * t);
      vec3 col = mix(uColorSecondary, uColorPrimary, clamp(chargeRing * 0.7 + sigil * 0.35, 0.0, 1.0));
      float alpha = clamp((outerRing * 0.92 + chargeRing * 0.9 + sigil * 0.55 + innerGlow) * pulse, 0.0, 1.0);
      gl_FragColor = vec4(col * 1.25, alpha);
      return;
    }

    float impactT = clamp((uProgress - windup) / max(0.05, 1.0 - windup), 0.0, 1.0);
    float fade = pow(1.0 - impactT, 1.3);
    float waveR = mix(0.1, 0.97, 1.0 - pow(1.0 - impactT, 2.4));
    float shock = exp(-pow((r - waveR) / mix(0.18, 0.08, impactT), 2.0));
    float boil = noise(vec2(angle * 4.5 + uTime * 1.8, r * 7.0 - uTime * 2.4));
    float miasma = (0.35 + 0.65 * boil) * (1.0 - smoothstep(waveR - 0.1, waveR + 0.05, r));
    float veins = pow(abs(sin(angle * 7.0 + boil * 3.2)), 10.0) * (1.0 - r) * 0.85;
    float coreFlash = exp(-r * 2.8) * (1.0 - smoothstep(0.0, 0.42, impactT));

    float energy = clamp(shock * 1.25 + miasma * 0.65 + veins * 0.9 + coreFlash * 1.2, 0.0, 1.65);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(veins * 0.75 + boil * 0.38 + shock * 0.25, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.32, clamp(energy * fade, 0.0, 1.0));
  }
`;

const PLAGUE_NOVA_DOME_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uWindupRatio;
  uniform float uTime;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  varying vec3 vNormalDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float windup = max(0.08, uWindupRatio);
    float rim = pow(1.0 - abs(vNormalDir.z), 1.8);
    float fume = noise(vUv * 10.0 + vec2(uTime * 1.6, -uTime * 3.1));

    if (uProgress < windup) {
      float t = clamp(uProgress / windup, 0.0, 1.0);
      vec3 col = mix(uColorSecondary, uColorPrimary, fume * 0.35);
      float alpha = clamp((rim * 0.65 + fume * 0.2) * (0.25 + 0.6 * t), 0.0, 0.72);
      gl_FragColor = vec4(col * 1.2, alpha);
      return;
    }

    float impactT = clamp((uProgress - windup) / max(0.05, 1.0 - windup), 0.0, 1.0);
    float fade = pow(1.0 - impactT, 1.45);
    float crackle = smoothstep(0.62, 0.92, fume);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(rim * 0.6 + crackle * 0.5, 0.0, 1.0));
    float alpha = clamp((rim * 0.85 + fume * 0.32 + crackle * 0.4) * fade, 0.0, 0.88);
    if (alpha < 0.03) {
      discard;
    }
    gl_FragColor = vec4(col * 1.35, alpha);
  }
`;

let sharedDiscGeo: THREE.PlaneGeometry | null = null;
let sharedOrbGeo: THREE.SphereGeometry | null = null;
let sharedDomeGeo: THREE.SphereGeometry | null = null;

function getSharedDisc(): THREE.PlaneGeometry {
  if (!sharedDiscGeo) {
    sharedDiscGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
  }
  return sharedDiscGeo;
}

function getSharedOrb(): THREE.SphereGeometry {
  if (!sharedOrbGeo) {
    sharedOrbGeo = new THREE.SphereGeometry(0.42, 16, 12);
  }
  return sharedOrbGeo;
}

function getSharedDome(): THREE.SphereGeometry {
  if (!sharedDomeGeo) {
    sharedDomeGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
  }
  return sharedDomeGeo;
}

/**
 * Multi-element VFX for the Plague Alchemist's regular flask cast:
 * swirling ember-and-lime ground rune ring + boiling additive potion flash orb.
 */
export function createAlchemistFlaskCastInstance(
  params: ShaderVfxSpawnParams
): ShaderVfxInstance {
  const duration = Math.max(0.45, params.durationSeconds || 0.7);
  const radius = Math.max(0.8, params.radiusMeters || 1.7);
  const primary = new THREE.Color(params.colorPrimary ?? '#f97316');
  const secondary = new THREE.Color(params.colorSecondary ?? '#4ade80');

  const groundMat = new THREE.ShaderMaterial({
    vertexShader: DEFAULT_VERTEX,
    fragmentShader: FLASK_CAST_GROUND_FRAGMENT,
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uColorPrimary: { value: primary.clone() },
      uColorSecondary: { value: secondary.clone() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const orbMat = new THREE.ShaderMaterial({
    vertexShader: DEFAULT_VERTEX,
    fragmentShader: ALCHEMIST_ORB_FRAGMENT,
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uColorPrimary: { value: primary.clone() },
      uColorSecondary: { value: secondary.clone() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const groundMesh = new THREE.Mesh(getSharedDisc(), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0.05;
  groundMesh.scale.set(radius * 2, radius * 2, 1);
  groundMesh.renderOrder = 11;

  const yaw = params.aimYaw ?? 0;
  const orbMesh = new THREE.Mesh(getSharedOrb(), orbMat);
  orbMesh.position.set(Math.sin(yaw) * 0.55, 1.08, Math.cos(yaw) * 0.55);
  orbMesh.renderOrder = 12;

  const group = new THREE.Group();
  group.name = `ShaderVfx_${params.effectId}`;
  group.position.set(params.x, params.y, params.z);
  group.add(groundMesh, orbMesh);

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
      const t = Math.min(1, elapsed / duration);
      groundMat.uniforms.uTime.value = elapsed;
      groundMat.uniforms.uProgress.value = t;
      orbMat.uniforms.uTime.value = elapsed;
      orbMat.uniforms.uProgress.value = t;
      orbMesh.scale.setScalar(0.65 + t * 1.45);
      orbMesh.position.y = 1.05 + t * 0.48;
      return elapsed < duration;
    },
    getDynamicLightState(): DynamicVfxLightState | null {
      const t = Math.min(1, elapsed / duration);
      if (t >= 1) {
        return null;
      }
      return {
        x: params.x + Math.sin(yaw) * 0.55,
        y: params.y + 1.15,
        z: params.z + Math.cos(yaw) * 0.55,
        color: secondary.getHex(),
        intensity: 3.6 * (1 - t),
        distance: 8,
      };
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      groundMat.dispose();
      orbMat.dispose();
    },
  };
}

/**
 * Multi-element VFX for the Plague Alchemist's special attack ("Plague Nova"):
 * charging violet/emerald ground sigil during windup, erupting into a billowing
 * toxic miasma dome + shockwave ring on detonation.
 */
export function createAlchemistPlagueNovaInstance(
  params: ShaderVfxSpawnParams
): ShaderVfxInstance {
  const duration = Math.max(0.8, params.durationSeconds || 1.65);
  const windupRatio = Math.max(0.08, Math.min(0.75, params.windupSeconds / duration));
  const radius = Math.max(1.4, params.radiusMeters || 4.0);
  const primary = new THREE.Color(params.colorPrimary ?? '#22c55e');
  const secondary = new THREE.Color(params.colorSecondary ?? '#a855f7');

  const groundMat = new THREE.ShaderMaterial({
    vertexShader: DEFAULT_VERTEX,
    fragmentShader: PLAGUE_NOVA_GROUND_FRAGMENT,
    uniforms: {
      uProgress: { value: 0 },
      uWindupRatio: { value: windupRatio },
      uTime: { value: 0 },
      uColorPrimary: { value: primary.clone() },
      uColorSecondary: { value: secondary.clone() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const domeMat = new THREE.ShaderMaterial({
    vertexShader: DEFAULT_VERTEX,
    fragmentShader: PLAGUE_NOVA_DOME_FRAGMENT,
    uniforms: {
      uProgress: { value: 0 },
      uWindupRatio: { value: windupRatio },
      uTime: { value: 0 },
      uColorPrimary: { value: primary.clone() },
      uColorSecondary: { value: secondary.clone() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const groundMesh = new THREE.Mesh(getSharedDisc(), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0.05;
  groundMesh.scale.set(radius * 2, radius * 2, 1);
  groundMesh.renderOrder = 10;

  const domeMesh = new THREE.Mesh(getSharedDome(), domeMat);
  domeMesh.position.y = 0.02;
  domeMesh.scale.setScalar(0.5);
  domeMesh.renderOrder = 11;

  const group = new THREE.Group();
  group.name = `ShaderVfx_${params.effectId}`;
  group.position.set(params.x, params.y, params.z);
  group.add(groundMesh, domeMesh);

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
      const t = Math.min(1, elapsed / duration);
      groundMat.uniforms.uTime.value = elapsed;
      groundMat.uniforms.uProgress.value = t;
      domeMat.uniforms.uTime.value = elapsed;
      domeMat.uniforms.uProgress.value = t;

      if (t < windupRatio) {
        const w = t / windupRatio;
        const rScale = radius * (0.2 + 0.16 * w);
        domeMesh.scale.set(rScale, rScale * 0.85, rScale);
      } else {
        const e = (t - windupRatio) / Math.max(0.05, 1 - windupRatio);
        const eased = 1 - Math.pow(1 - e, 2.3);
        const rScale = radius * (0.36 + 0.68 * eased);
        domeMesh.scale.set(rScale, rScale * (0.72 + 0.18 * eased), rScale);
      }
      return elapsed < duration;
    },
    getDynamicLightState(): DynamicVfxLightState | null {
      const t = Math.min(1, elapsed / duration);
      if (t >= 1) {
        return null;
      }
      const inWindup = t < windupRatio;
      const intensity = inWindup
        ? 2.2 + 3.0 * (t / windupRatio)
        : 6.2 * Math.pow(1 - (t - windupRatio) / Math.max(0.05, 1 - windupRatio), 1.4);
      return {
        x: params.x,
        y: params.y + 1.1,
        z: params.z,
        color: inWindup ? secondary.getHex() : primary.getHex(),
        intensity,
        distance: 14,
      };
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      groundMat.dispose();
      domeMat.dispose();
    },
  };
}
