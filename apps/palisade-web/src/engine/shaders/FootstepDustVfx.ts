import * as THREE from 'three';
import type { ShaderVfxInstance, ShaderVfxSpawnParams } from './ShaderVfxRegistry';

const DUST_VERTEX = /* glsl */ `
  uniform float uScale;
  uniform float uRotation;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    float cs = cos(uRotation);
    float sn = sin(uRotation);
    vec2 rotated = mat2(cs, -sn, sn, cs) * (position.xy * uScale);
    vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvCenter.xy += rotated;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

const DUST_FRAGMENT = /* glsl */ `
  uniform float uAlpha;
  uniform float uSeed;
  uniform vec3 uColor;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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
    if (uAlpha <= 0.001) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float n = noise(p * 2.6 + vec2(uSeed * 4.1, uSeed * 2.3));
    float density = smoothstep(0.95, 0.15, r) * (0.65 + n * 0.35);
    gl_FragColor = vec4(uColor, clamp(density * uAlpha, 0.0, 0.72));
  }
`;

let sharedDustPlaneGeo: THREE.PlaneGeometry | null = null;

function getSharedDustPlane(): THREE.PlaneGeometry {
  if (!sharedDustPlaneGeo) {
    sharedDustPlaneGeo = new THREE.PlaneGeometry(1, 1);
  }
  return sharedDustPlaneGeo;
}

/**
 * Lightweight camera-facing dust puff burst spawned on footfalls and jump landings,
 * tinted declaratively by the active map's `environment.surfaceFootsteps.dustColor`.
 */
export function createFootstepDustInstance(
  params: ShaderVfxSpawnParams
): ShaderVfxInstance {
  const isLanding = params.radiusMeters >= 0.75;
  const puffCount = isLanding ? 6 : 3;
  const duration = Math.max(0.28, params.durationSeconds || (isLanding ? 0.48 : 0.36));
  const color = new THREE.Color(params.colorPrimary ?? '#d4c9b4');
  const peakAlpha = isLanding ? 0.58 : 0.42;

  const group = new THREE.Group();
  group.name = 'ShaderVfx_footstep_dust';
  group.position.set(params.x, params.y + 0.06, params.z);

  const puffs: Array<{
    mesh: THREE.Mesh;
    uScale: { value: number };
    uAlpha: { value: number };
    uRotation: { value: number };
    angle: number;
    speed: number;
    rise: number;
    baseScale: number;
    maxScale: number;
  }> = [];
  const mats: THREE.ShaderMaterial[] = [];

  for (let i = 0; i < puffCount; i += 1) {
    const angle = (i / puffCount) * Math.PI * 2 + (params.x * 1.3 + params.z * 0.7);
    const uScale = { value: 0.25 };
    const uAlpha = { value: peakAlpha };
    const uRotation = { value: i * 1.1 };
    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      uniforms: {
        uScale,
        uAlpha,
        uRotation,
        uSeed: { value: i * 1.7 + 0.3 },
        uColor: { value: color },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    mats.push(mat);

    const mesh = new THREE.Mesh(getSharedDustPlane(), mat);
    mesh.renderOrder = 8;
    group.add(mesh);
    puffs.push({
      mesh,
      uScale,
      uAlpha,
      uRotation,
      angle,
      speed: isLanding ? 0.95 + (i % 2) * 0.35 : 0.42 + (i % 2) * 0.2,
      rise: isLanding ? 0.36 : 0.22,
      baseScale: isLanding ? 0.34 : 0.24,
      maxScale: isLanding ? 0.88 : 0.56,
    });
  }

  let elapsed = 0;
  let disposed = false;

  return {
    effectId: 'footstep_dust',
    group,
    update(dtSeconds: number): boolean {
      if (disposed) {
        return false;
      }
      elapsed += Math.max(0, dtSeconds);
      const t = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - t, 2.2);
      const fade = (1 - t) * Math.min(1, t * 5);

      for (const puff of puffs) {
        puff.mesh.position.set(
          Math.cos(puff.angle) * puff.speed * ease,
          puff.rise * ease,
          Math.sin(puff.angle) * puff.speed * ease
        );
        puff.uScale.value = puff.baseScale + (puff.maxScale - puff.baseScale) * ease;
        puff.uAlpha.value = peakAlpha * fade;
        puff.uRotation.value += dtSeconds * 0.65;
      }

      return elapsed < duration;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      for (const mat of mats) {
        mat.dispose();
      }
    },
  };
}
