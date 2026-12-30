import * as THREE from 'three';
import type { PlayerSkillLaunchEventPayload } from '@average.dev/palisade-shared';
import type {
  DynamicVfxLightState,
  ShaderVfxInstance,
  ShaderVfxSpawnParams,
} from './ShaderVfxRegistry';

const BASIC_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SPHERE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SMOKE_PLUME_VERTEX = /* glsl */ `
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

const NOISE_GLSL = /* glsl */ `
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }
`;

const SMOKE_PLUME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform float uHeat;
  uniform float uSeed;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  ${NOISE_GLSL}

  void main() {
    if (uAlpha <= 0.001) discard;
    vec2 p = (vUv - 0.5) * 2.0;

    // Domain-warp UV coordinates with scrolling FBM for turbulent, non-circular smoke billows
    vec2 drift = vec2(uTime * 0.42 + uSeed * 3.1, -uTime * 0.58 + uSeed * 1.7);
    float warpA = fbm(p * 1.9 + drift);
    float warpB = fbm(p * 2.6 - drift * 0.8 + vec2(warpA * 1.15, -warpA * 0.9));
    vec2 wp = p + vec2(warpA - 0.5, warpB - 0.5) * 0.68;

    float r = length(wp);
    float billow = fbm(wp * 2.8 + vec2(uSeed * 5.3, -uTime * 0.72));
    float density = smoothstep(0.96, 0.22, r) * smoothstep(0.22, 0.78, billow + (1.0 - r) * 0.45);
    if (density <= 0.01) discard;

    // Cool dark charcoal smoke -> warm ember-lit smoke -> blazing white-gold/orange fireball
    vec3 sootDark = vec3(0.11, 0.09, 0.09);
    vec3 sootLight = vec3(0.28, 0.25, 0.24);
    vec3 smokeCol = mix(sootDark, sootLight, smoothstep(0.25, 0.88, billow));

    float fireCore = smoothstep(0.32, 0.88, billow) * smoothstep(0.85, 0.12, r);
    vec3 flameCol = mix(uColorPrimary, uColorSecondary, clamp(fireCore * 1.15, 0.0, 1.0));
    flameCol = mix(flameCol, vec3(1.0, 0.96, 0.86), smoothstep(0.68, 1.0, fireCore * uHeat));

    float heatMask = clamp(uHeat * (0.45 + fireCore * 0.95), 0.0, 1.0);
    vec3 col = mix(smokeCol, flameCol * (1.0 + uHeat * 0.45), heatMask);
    float alpha = clamp(density * uAlpha, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

const RUNE_CIRCLE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform float uExpand;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  ${NOISE_GLSL}

  float segmentDist(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0 || uAlpha <= 0.001) discard;

    float expandR = max(0.08, uExpand);
    vec2 sp = p / expandR;
    float sr = length(sp);
    if (sr > 1.05) discard;

    float spin = uTime * 1.15;
    float cs = cos(spin);
    float sn = sin(spin);
    vec2 rp = mat2(cs, -sn, sn, cs) * sp;

    float outerRing = exp(-pow((sr - 0.90) / 0.045, 2.0));
    float midRing = exp(-pow((sr - 0.72) / 0.032, 2.0));
    float innerRing = exp(-pow((sr - 0.28) / 0.028, 2.0));

    float ang = atan(rp.y, rp.x);
    float ticks = smoothstep(0.55, 0.9, sin(ang * 20.0)) *
      smoothstep(0.73, 0.76, sr) * (1.0 - smoothstep(0.86, 0.89, sr));

    float star = 0.0;
    for (int i = 0; i < 5; i++) {
      float a0 = float(i) * 1.25663706 + 1.570796;
      float a1 = float((i + 2) % 5) * 1.25663706 + 1.570796;
      vec2 v0 = vec2(cos(a0), sin(a0)) * 0.72;
      vec2 v1 = vec2(cos(a1), sin(a1)) * 0.72;
      float d = segmentDist(rp, v0, v1);
      star = max(star, exp(-pow(d / 0.032, 2.0)));
    }

    float swirl = fbm(vec2(ang * 2.5 + sr * 4.5, sr * 3.5 + uTime * 2.4));
    float vortex = swirl * smoothstep(0.95, 0.2, sr) * 0.65;

    float intensity = outerRing * 1.25 + midRing * 0.85 + innerRing * 0.9 +
      ticks * 0.8 + star * 1.35 + vortex;
    float edgeFade = smoothstep(1.04, 0.92, sr);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(star * 0.75 + outerRing * 0.6, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.45, clamp(intensity * edgeFade * uAlpha, 0.0, 1.0));
  }
`;

const FLAME_RIBBON_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform float uSpeed;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  ${NOISE_GLSL}

  void main() {
    if (uAlpha <= 0.001) discard;
    float n1 = fbm(vec2(vUv.x * 8.0 - uTime * uSpeed, vUv.y * 2.5 + uTime * 0.8));
    float n2 = fbm(vec2(vUv.x * 14.0 - uTime * uSpeed * 1.4, vUv.y * 3.0 - uTime * 1.2));
    float mask = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
    float core = clamp(n1 * 0.75 + n2 * 0.55, 0.0, 1.25);
    float alpha = smoothstep(0.28, 0.78, core) * mask * uAlpha;
    vec3 col = mix(uColorPrimary, uColorSecondary, smoothstep(0.45, 0.95, core));
    col = mix(col, vec3(1.0, 0.98, 0.9), smoothstep(0.88, 1.2, core));
    gl_FragColor = vec4(col * 1.6, clamp(alpha, 0.0, 1.0));
  }
`;

const UPDRAFT_CYLINDER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  ${NOISE_GLSL}

  void main() {
    if (uAlpha <= 0.001) discard;
    float flame = fbm(vec2(vUv.x * 6.0 + uTime * 0.6, vUv.y * 3.2 - uTime * 3.8));
    float streaks = pow(abs(sin(vUv.x * 18.84 + flame * 2.0)), 4.0);
    float vertFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
    float energy = (flame * 0.85 + streaks * 0.55) * vertFade;
    vec3 col = mix(uColorPrimary, uColorSecondary, smoothstep(0.35, 0.85, energy));
    gl_FragColor = vec4(col * 1.4, clamp(energy * uAlpha * 1.25, 0.0, 1.0));
  }
`;

const SOLAR_CORE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  ${NOISE_GLSL}

  void main() {
    if (uAlpha <= 0.001) discard;
    float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 2.2);
    float turb = fbm(vUv * 5.0 + vec2(uTime * 1.8, -uTime * 1.3));
    vec3 inner = mix(uColorSecondary, vec3(1.0, 0.99, 0.92), 0.72 + turb * 0.25);
    vec3 col = mix(inner, uColorPrimary, fresnel * 0.85);
    gl_FragColor = vec4(col * 1.9, clamp(uAlpha * (0.75 + fresnel * 0.45), 0.0, 1.0));
  }
`;

const SCORCHED_CRATER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  ${NOISE_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0 || uAlpha <= 0.001) discard;

    float ang = atan(p.y, p.x);
    float n = fbm(vec2(ang * 2.8, r * 4.5));
    float cracks = pow(abs(sin(ang * 7.0 + n * 4.2)), 12.0) * smoothstep(0.95, 0.15, r);
    float charDisc = smoothstep(0.98, 0.42, r) * (0.65 + n * 0.35);
    float pulse = 0.75 + 0.25 * sin(uTime * 5.5 - r * 3.0);
    float rim = exp(-pow((r - 0.82) / 0.11, 2.0)) * 0.6;
    float ember = (cracks * 1.3 + exp(-r * 2.6) * 0.85 + rim) * pulse;

    vec3 col = mix(vec3(0.08, 0.04, 0.03), uColorPrimary, clamp(ember, 0.0, 1.0));
    col = mix(col, uColorSecondary, smoothstep(0.75, 1.35, ember));
    float alpha = clamp((charDisc * 0.78 + ember * 0.85) * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(col * 1.35, alpha);
  }
`;

const SHOCKWAVE_RING_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float waveR = mix(0.08, 0.96, 1.0 - pow(1.0 - uProgress, 2.5));
    float width = mix(0.18, 0.05, uProgress);
    float ring = exp(-pow((r - waveR) / max(0.02, width), 2.0));
    float fade = pow(1.0 - uProgress, 1.5);
    vec3 col = mix(uColorPrimary, uColorSecondary, ring * 0.75);
    gl_FragColor = vec4(col * 1.65, clamp(ring * fade * 1.2, 0.0, 1.0));
  }
`;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function buildHelicalCurve(
  radius: number,
  height: number,
  turns: number,
  phaseOffset: number
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const segments = 24;
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const angle = phaseOffset + t * Math.PI * 2 * turns;
    const r = radius * (1 - t * 0.25);
    pts.push(new THREE.Vector3(Math.cos(angle) * r, t * height, Math.sin(angle) * r));
  }
  return new THREE.CatmullRomCurve3(pts);
}

interface SharedInfernoGeometries {
  runeGeo: THREE.PlaneGeometry;
  updraftGeo: THREE.CylinderGeometry;
  helixTubeGeos: THREE.TubeGeometry[];
  torusGeo: THREE.TorusGeometry;
  coreGeo: THREE.SphereGeometry;
  muzzleGeo: THREE.PlaneGeometry;
  tailGeo: THREE.ConeGeometry;
  flashGeo: THREE.SphereGeometry;
  shockGeo: THREE.PlaneGeometry;
  craterGeo: THREE.PlaneGeometry;
  plumeGeo: THREE.PlaneGeometry;
}

let sharedInfernoGeometries: SharedInfernoGeometries | null = null;

function getSharedInfernoGeometries(): SharedInfernoGeometries {
  if (sharedInfernoGeometries) {
    return sharedInfernoGeometries;
  }
  const tailGeo = new THREE.ConeGeometry(0.46, 2.9, 12, 1, true);
  tailGeo.rotateX(Math.PI / 2);
  tailGeo.translate(0, 0, -1.55);

  const helixTubeGeos: THREE.TubeGeometry[] = [];
  for (let i = 0; i < 3; i += 1) {
    const curve = buildHelicalCurve(1.45, 3.4, 1.35, (i * Math.PI * 2) / 3);
    helixTubeGeos.push(new THREE.TubeGeometry(curve, 32, 0.085, 6, false));
  }

  sharedInfernoGeometries = {
    runeGeo: new THREE.PlaneGeometry(5.8, 5.8),
    updraftGeo: new THREE.CylinderGeometry(1.15, 1.55, 3.8, 24, 1, true),
    helixTubeGeos,
    torusGeo: new THREE.TorusGeometry(1.32, 0.14, 10, 48),
    coreGeo: new THREE.SphereGeometry(0.48, 20, 16),
    muzzleGeo: new THREE.PlaneGeometry(3.2, 3.2),
    tailGeo,
    flashGeo: new THREE.SphereGeometry(1, 20, 16),
    shockGeo: new THREE.PlaneGeometry(1, 1),
    craterGeo: new THREE.PlaneGeometry(1, 1),
    plumeGeo: new THREE.PlaneGeometry(1, 1),
  };
  return sharedInfernoGeometries;
}

interface SmokePlumeUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAlpha: THREE.IUniform<number>;
  uHeat: THREE.IUniform<number>;
  uSeed: THREE.IUniform<number>;
  uScale: THREE.IUniform<number>;
  uRotation: THREE.IUniform<number>;
  uColorPrimary: THREE.IUniform<THREE.Color>;
  uColorSecondary: THREE.IUniform<THREE.Color>;
}

interface SmokePlumePuff {
  mesh: THREE.Mesh;
  uniforms: SmokePlumeUniforms;
  angle: number;
  baseRadius: number;
  speed: number;
  riseSpeed: number;
  minScale: number;
  maxScale: number;
  spinSpeed: number;
  baseRot: number;
  delay: number;
  life: number;
  elev: number;
}

function createSmokePlumeMesh(
  name: string,
  geo: THREE.PlaneGeometry,
  primary: THREE.Color,
  secondary: THREE.Color,
  seed: number,
  renderOrder: number,
  disposableMats: THREE.Material[]
): { mesh: THREE.Mesh; uniforms: SmokePlumeUniforms } {
  const uniforms: SmokePlumeUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uHeat: { value: 0 },
    uSeed: { value: seed },
    uScale: { value: 1 },
    uRotation: { value: seed * 2.1 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: SMOKE_PLUME_VERTEX,
    fragmentShader: SMOKE_PLUME_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  disposableMats.push(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.renderOrder = renderOrder;
  return { mesh, uniforms };
}

/**
 * 4-stage caster-side VFX matching `special_skill.mp4`:
 * 1. Expanding 5-point crimson/gold arcane rune circle + soft billowing ground smoke.
 * 2. Vertical updraft flare cylinder + 3 helical ascending ember ribbons.
 * 3. Twin 3D counter-orbiting FBM fire ribbons + live-aiming white-hot solar core.
 * 4. Muzzle shockwave ring + blazing comet streaking toward the live-aimed target.
 * Dynamic lighting is emitted via `getDynamicLightState()` onto a permanent pooled PointLight.
 */
export function createInfernoAscensionCastInstance(
  params: ShaderVfxSpawnParams
): ShaderVfxInstance {
  const shared = getSharedInfernoGeometries();
  const primary = new THREE.Color(params.colorPrimary ?? '#ff5a1f');
  const secondary = new THREE.Color(params.colorSecondary ?? '#ffd166');
  const lightColorHex = secondary.getHex();
  const launchOffset = params.launchOffsetSeconds ?? 3.15;
  let aimYaw = params.aimYaw ?? 0;
  let hasLaunched = false;
  let launchElapsed = launchOffset;

  const endPos = new THREE.Vector3(
    (params.targetX ?? params.x + Math.sin(aimYaw) * 14) - params.x,
    (params.targetY ?? params.y) - params.y + 0.25,
    (params.targetZ ?? params.z + Math.cos(aimYaw) * 14) - params.z
  );
  let flightSeconds = Math.max(0.2, Math.hypot(endPos.x, endPos.z) / 34);
  let totalDuration = Math.max(params.durationSeconds, launchOffset + flightSeconds + 0.45);

  const group = new THREE.Group();
  group.name = 'ShaderVfx_inferno_ascension';
  group.position.set(params.x, params.y, params.z);

  const disposableMats: THREE.Material[] = [];

  // Stage 1: Arcane rune ground disc
  const runeUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uExpand: { value: 0.1 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const runeMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERTEX,
    fragmentShader: RUNE_CIRCLE_FRAGMENT,
    uniforms: runeUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const runeDisc = new THREE.Mesh(shared.runeGeo, runeMat);
  runeDisc.rotation.x = -Math.PI / 2;
  runeDisc.position.y = 0.06;
  runeDisc.renderOrder = 12;
  group.add(runeDisc);
  disposableMats.push(runeMat);

  // Stage 1-2: Billowing ground-swirl FBM smoke puffs (replaces rocks & dot particles)
  const castSmokePuffs: SmokePlumePuff[] = [];
  for (let i = 0; i < 12; i += 1) {
    const frac = (i * 0.61803398875) % 1;
    const { mesh, uniforms } = createSmokePlumeMesh(
      'InfernoCastSmokePlume',
      shared.plumeGeo,
      primary,
      secondary,
      i * 1.37 + 0.4,
      11,
      disposableMats
    );
    mesh.position.set(0, 0.25, 0);
    group.add(mesh);
    castSmokePuffs.push({
      mesh,
      uniforms,
      angle: (i / 12) * Math.PI * 2 + frac * 0.4,
      baseRadius: 1.05 + frac * 1.15,
      speed: 1.35 + (i % 3) * 0.45,
      riseSpeed: 0.72 + frac * 0.55,
      minScale: 0.9,
      maxScale: 2.6 + (i % 3) * 0.5,
      spinSpeed: (i % 2 === 0 ? 1 : -1) * (0.28 + frac * 0.25),
      baseRot: frac * Math.PI * 2,
      delay: 0.22 + (i % 6) * 0.12,
      life: 1.65 + frac * 0.55,
      elev: 0.2,
    });
  }

  // Stage 2: Vertical updraft flare cylinder
  const updraftUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const updraftMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERTEX,
    fragmentShader: UPDRAFT_CYLINDER_FRAGMENT,
    uniforms: updraftUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const updraftMesh = new THREE.Mesh(shared.updraftGeo, updraftMat);
  updraftMesh.position.y = 1.9;
  updraftMesh.renderOrder = 12;
  group.add(updraftMesh);
  disposableMats.push(updraftMat);

  // Stage 2: 3 Helical ascending ember ribbons
  const helixUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uSpeed: { value: 2.8 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const helixMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERTEX,
    fragmentShader: FLAME_RIBBON_FRAGMENT,
    uniforms: helixUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  disposableMats.push(helixMat);
  const helixGroup = new THREE.Group();
  for (let i = 0; i < shared.helixTubeGeos.length; i += 1) {
    const mesh = new THREE.Mesh(shared.helixTubeGeos[i], helixMat);
    mesh.renderOrder = 13;
    helixGroup.add(mesh);
  }
  group.add(helixGroup);

  // Stage 3: Twin counter-orbiting 3D fire ribbons + swelling solar orb core
  const orbitGroup = new THREE.Group();
  orbitGroup.position.y = 2.35;
  const ribbonUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uSpeed: { value: 3.4 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const ribbonMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERTEX,
    fragmentShader: FLAME_RIBBON_FRAGMENT,
    uniforms: ribbonUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const ribbonA = new THREE.Mesh(shared.torusGeo, ribbonMat);
  ribbonA.rotation.set(0.45, 0, 0.35);
  ribbonA.renderOrder = 14;
  const ribbonB = new THREE.Mesh(shared.torusGeo, ribbonMat);
  ribbonB.rotation.set(-0.55, 1.2, -0.4);
  ribbonB.renderOrder = 14;
  orbitGroup.add(ribbonA, ribbonB);
  group.add(orbitGroup);
  disposableMats.push(ribbonMat);

  const coreUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const coreMat = new THREE.ShaderMaterial({
    vertexShader: SPHERE_VERTEX,
    fragmentShader: SOLAR_CORE_FRAGMENT,
    uniforms: coreUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreMesh = new THREE.Mesh(shared.coreGeo, coreMat);
  coreMesh.position.set(Math.sin(aimYaw) * 0.65, 2.35, Math.cos(aimYaw) * 0.65);
  coreMesh.renderOrder = 15;
  group.add(coreMesh);
  disposableMats.push(coreMat);

  // Stage 4: Muzzle shockwave ring + blazing comet
  const muzzleUniforms = {
    uProgress: { value: 0 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const muzzleMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERTEX,
    fragmentShader: SHOCKWAVE_RING_FRAGMENT,
    uniforms: muzzleUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const muzzleMesh = new THREE.Mesh(shared.muzzleGeo, muzzleMat);
  muzzleMesh.position.set(Math.sin(aimYaw) * 0.9, 2.35, Math.cos(aimYaw) * 0.9);
  muzzleMesh.rotation.y = aimYaw;
  muzzleMesh.visible = false;
  muzzleMesh.renderOrder = 16;
  group.add(muzzleMesh);
  disposableMats.push(muzzleMat);

  const cometGroup = new THREE.Group();
  cometGroup.visible = false;
  const cometHead = new THREE.Mesh(shared.coreGeo, coreMat);
  cometHead.scale.setScalar(1.25);
  const tailMesh = new THREE.Mesh(shared.tailGeo, ribbonMat);
  cometGroup.add(cometHead, tailMesh);
  group.add(cometGroup);

  const startPos = new THREE.Vector3(Math.sin(aimYaw) * 0.7, 2.35, Math.cos(aimYaw) * 0.7);
  let elapsed = 0;
  let disposed = false;
  let dynamicLightIntensity = 0;
  const lightLocalPos = new THREE.Vector3(0, 2.4, 0);

  return {
    effectId: params.effectId,
    sessionId: params.sessionId,
    group,
    updateAimYaw(nextAimYaw: number): void {
      if (disposed || hasLaunched || !Number.isFinite(nextAimYaw)) {
        return;
      }
      aimYaw = nextAimYaw;
      coreMesh.position.set(Math.sin(aimYaw) * 0.65, 2.35, Math.cos(aimYaw) * 0.65);
      muzzleMesh.position.set(Math.sin(aimYaw) * 0.9, 2.35, Math.cos(aimYaw) * 0.9);
      muzzleMesh.rotation.y = aimYaw;
      startPos.set(Math.sin(aimYaw) * 0.7, 2.35, Math.cos(aimYaw) * 0.7);
      if (!params.sessionId) {
        return;
      }
      const dist = Math.hypot(endPos.x, endPos.z) || 14;
      endPos.set(Math.sin(aimYaw) * dist, endPos.y, Math.cos(aimYaw) * dist);
    },
    onSkillLaunch(payload: PlayerSkillLaunchEventPayload): void {
      if (disposed || hasLaunched) {
        return;
      }
      hasLaunched = true;
      launchElapsed = elapsed;
      aimYaw = payload.aimYaw;
      startPos.set(Math.sin(aimYaw) * 0.7, 2.35, Math.cos(aimYaw) * 0.7);
      endPos.set(
        payload.targetX - group.position.x,
        payload.targetY - group.position.y + 0.25,
        payload.targetZ - group.position.z
      );
      muzzleMesh.position.set(Math.sin(aimYaw) * 0.9, 2.35, Math.cos(aimYaw) * 0.9);
      muzzleMesh.rotation.y = aimYaw;
      flightSeconds = Math.max(
        0.18,
        Math.hypot(endPos.x, endPos.z) / Math.max(1, payload.speedMetersPerSec)
      );
      totalDuration = Math.max(totalDuration, launchElapsed + flightSeconds + 0.45);
    },
    getDynamicLightState(): DynamicVfxLightState | null {
      if (disposed || dynamicLightIntensity <= 0.01) {
        return null;
      }
      return {
        x: group.position.x + lightLocalPos.x,
        y: group.position.y + lightLocalPos.y,
        z: group.position.z + lightLocalPos.z,
        color: lightColorHex,
        intensity: dynamicLightIntensity,
        distance: 12,
      };
    },
    update(dtSeconds: number): boolean {
      if (disposed) {
        return false;
      }
      elapsed += Math.max(0, dtSeconds);

      if (!hasLaunched && elapsed >= launchOffset) {
        hasLaunched = true;
        launchElapsed = elapsed;
      }

      // Stage 1: Rune circle (0..3.65s)
      const runeFadeIn = smoothstep(0.0, 0.35, elapsed);
      const runeFadeOut = 1 - smoothstep(2.9, 3.65, elapsed);
      runeUniforms.uTime.value = elapsed;
      runeUniforms.uExpand.value = 0.25 + 0.75 * smoothstep(0.0, 0.9, elapsed);
      runeUniforms.uAlpha.value = runeFadeIn * runeFadeOut;

      // Stage 1-2: Billowing ground-swirl FBM smoke puffs curling around the rune circle
      for (const puff of castSmokePuffs) {
        const localT = elapsed - puff.delay;
        const p = localT / puff.life;
        if (localT <= 0 || p >= 1) {
          puff.mesh.visible = false;
          continue;
        }
        puff.mesh.visible = true;
        const ease = 1 - Math.pow(1 - p, 2.0);
        const radius = puff.baseRadius + puff.speed * ease;
        const angle = puff.angle + localT * 0.42;
        puff.mesh.position.set(
          Math.cos(angle) * radius,
          puff.elev + puff.riseSpeed * ease * 1.4,
          Math.sin(angle) * radius
        );
        puff.uniforms.uTime.value = elapsed;
        puff.uniforms.uScale.value = puff.minScale + (puff.maxScale - puff.minScale) * ease;
        puff.uniforms.uRotation.value = puff.baseRot + localT * puff.spinSpeed;
        puff.uniforms.uHeat.value = 0.32 * (1 - p * 0.78);
        puff.uniforms.uAlpha.value =
          smoothstep(0.0, 0.22, p) * (1 - smoothstep(0.45, 1.0, p)) * 0.56;
      }

      // Stage 2: Updraft cylinder & helical ember ribbons (0.95..3.25s)
      const updraftAlpha =
        smoothstep(0.95, 1.35, elapsed) * (1 - smoothstep(2.75, 3.25, elapsed));
      updraftUniforms.uTime.value = elapsed;
      updraftUniforms.uAlpha.value = updraftAlpha * 0.85;
      helixUniforms.uTime.value = elapsed;
      helixUniforms.uAlpha.value = updraftAlpha * 0.95;
      helixGroup.rotation.y = elapsed * 2.2;

      // Stage 3: Twin counter-orbiting ribbons + swelling solar orb (1.85..launchElapsed)
      const chargeIn = smoothstep(1.85, 2.35, elapsed);
      const chargeOut = hasLaunched ? 1 - smoothstep(launchElapsed, launchElapsed + 0.25, elapsed) : 1;
      const chargeAlpha = chargeIn * chargeOut;
      ribbonUniforms.uTime.value = elapsed;
      ribbonUniforms.uAlpha.value = Math.max(chargeAlpha, hasLaunched ? 0.95 : 0);
      orbitGroup.visible = chargeAlpha > 0.01;
      ribbonA.rotation.y = elapsed * 4.2;
      ribbonB.rotation.y = -elapsed * 4.8;
      const orbScale = 0.25 + 1.05 * smoothstep(1.9, launchOffset, elapsed);
      coreUniforms.uTime.value = elapsed;
      coreUniforms.uAlpha.value = Math.max(chargeAlpha, hasLaunched ? 1 : 0);
      coreMesh.visible = !hasLaunched;
      coreMesh.scale.setScalar(orbScale);
      lightLocalPos.set(0, 2.4, 0);
      dynamicLightIntensity = chargeAlpha * 6.5;

      // Stage 4: Muzzle shockwave + blazing comet streak
      if (hasLaunched) {
        const sinceLaunch = elapsed - launchElapsed;
        const muzzleP = Math.min(1, sinceLaunch / 0.45);
        muzzleMesh.visible = muzzleP < 1;
        muzzleUniforms.uProgress.value = muzzleP;

        const flightP = Math.min(1, sinceLaunch / flightSeconds);
        cometGroup.visible = flightP < 1;
        cometGroup.position.lerpVectors(startPos, endPos, flightP);
        cometGroup.lookAt(
          group.position.x + endPos.x,
          group.position.y + endPos.y,
          group.position.z + endPos.z
        );
        lightLocalPos.copy(cometGroup.position);
        dynamicLightIntensity = (1 - flightP) * 7.5;
      }

      return elapsed < totalDuration;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      for (const mat of disposableMats) {
        mat.dispose();
      }
    },
  };
}

/**
 * Stage 5 impact detonation matching `special_skill.mp4`:
 * - White-gold core flash + radial ground shockwave
 * - 18 billowing FBM fire-to-smoke volumetric plumes (zero hard circular edges)
 * - 10 slow-rising ember-lit crater smoke wisps + lingering scorched crater disc + pooled light
 */
export function createInfernoAscensionImpactInstance(
  params: ShaderVfxSpawnParams
): ShaderVfxInstance {
  const shared = getSharedInfernoGeometries();
  const duration = Math.max(2.0, params.durationSeconds || 4.0);
  const radius = Math.max(2.2, params.radiusMeters || 4.2);
  const primary = new THREE.Color(params.colorPrimary ?? '#ff5a1f');
  const secondary = new THREE.Color(params.colorSecondary ?? '#ffd166');

  const group = new THREE.Group();
  group.name = 'ShaderVfx_inferno_ascension_impact';
  group.position.set(params.x, params.y, params.z);

  const disposableMats: THREE.Material[] = [];

  // White-gold core flash sphere
  const flashMat = new THREE.MeshBasicMaterial({
    color: '#fff6d6',
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashMesh = new THREE.Mesh(shared.flashGeo, flashMat);
  flashMesh.position.y = 0.8;
  flashMesh.renderOrder = 18;
  group.add(flashMesh);
  disposableMats.push(flashMat);

  // Rapid ground shockwave ring
  const shockUniforms = {
    uProgress: { value: 0 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const shockMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERTEX,
    fragmentShader: SHOCKWAVE_RING_FRAGMENT,
    uniforms: shockUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shockMesh = new THREE.Mesh(shared.shockGeo, shockMat);
  shockMesh.rotation.x = -Math.PI / 2;
  shockMesh.scale.set(radius * 2.5, radius * 2.5, 1);
  shockMesh.position.y = 0.08;
  shockMesh.renderOrder = 15;
  group.add(shockMesh);
  disposableMats.push(shockMat);

  // Lingering scorched glowing crater
  const craterUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uColorPrimary: { value: primary },
    uColorSecondary: { value: secondary },
  };
  const craterMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERTEX,
    fragmentShader: SCORCHED_CRATER_FRAGMENT,
    uniforms: craterUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const craterMesh = new THREE.Mesh(shared.craterGeo, craterMat);
  craterMesh.rotation.x = -Math.PI / 2;
  craterMesh.scale.set(radius * 2.1, radius * 2.1, 1);
  craterMesh.position.y = 0.05;
  craterMesh.renderOrder = 9;
  group.add(craterMesh);
  disposableMats.push(craterMat);

  // 18 billowing FBM fire-to-smoke explosion plumes (replaces hard-edged fireball spheres)
  const blastPlumes: SmokePlumePuff[] = [];
  for (let i = 0; i < 18; i += 1) {
    const frac = (i * 0.61803398875) % 1;
    const isCore = i < 6;
    const { mesh, uniforms } = createSmokePlumeMesh(
      'InfernoImpactFirePlume',
      shared.plumeGeo,
      primary,
      secondary,
      i * 1.93 + 0.7,
      isCore ? 17 : 16,
      disposableMats
    );
    group.add(mesh);
    blastPlumes.push({
      mesh,
      uniforms,
      angle: (i / 18) * Math.PI * 2 + frac * 0.35,
      baseRadius: isCore ? 0.25 : 0.65 + frac * 0.55,
      speed: isCore ? 1.85 + frac * 1.1 : 2.9 + frac * 2.1,
      riseSpeed: isCore ? 3.2 + frac * 1.6 : 1.5 + frac * 1.8,
      minScale: isCore ? 1.25 : 0.95,
      maxScale: isCore ? 4.8 + frac * 1.4 : 3.2 + frac * 1.6,
      spinSpeed: (i % 2 === 0 ? 1 : -1) * (0.25 + frac * 0.35),
      baseRot: frac * Math.PI * 2,
      delay: i * 0.028,
      life: isCore ? 2.6 : 2.1 + frac * 0.85,
      elev: isCore ? 0.75 : 0.32,
    });
  }

  // 10 slow-rising lingering smoke wisps drifting off the glowing scorched crater
  const craterSmokePlumes: SmokePlumePuff[] = [];
  for (let i = 0; i < 10; i += 1) {
    const frac = (i * 0.38196601125) % 1;
    const { mesh, uniforms } = createSmokePlumeMesh(
      'InfernoCraterSmokePlume',
      shared.plumeGeo,
      primary,
      secondary,
      i * 2.71 + 4.2,
      14,
      disposableMats
    );
    group.add(mesh);
    craterSmokePlumes.push({
      mesh,
      uniforms,
      angle: (i / 10) * Math.PI * 2 + frac * 0.5,
      baseRadius: (0.25 + frac * 0.58) * radius,
      speed: 0.35 + frac * 0.45,
      riseSpeed: 2.3 + frac * 1.6,
      minScale: 1.1,
      maxScale: 3.1 + frac * 1.4,
      spinSpeed: (i % 2 === 0 ? 1 : -1) * (0.18 + frac * 0.2),
      baseRot: frac * Math.PI * 2,
      delay: 0.28 + (i % 5) * 0.26,
      life: duration - 0.35,
      elev: 0.2,
    });
  }

  let elapsed = 0;
  let disposed = false;
  let dynamicLightIntensity = 11;

  return {
    effectId: params.effectId,
    group,
    getDynamicLightState(): DynamicVfxLightState | null {
      if (disposed || dynamicLightIntensity <= 0.01) {
        return null;
      }
      return {
        x: group.position.x,
        y: group.position.y + 2.2,
        z: group.position.z,
        color: 0xff9b42,
        intensity: dynamicLightIntensity,
        distance: radius * 4,
      };
    },
    update(dtSeconds: number): boolean {
      if (disposed) {
        return false;
      }
      elapsed += Math.max(0, dtSeconds);

      const flashP = Math.min(1, elapsed / 0.45);
      flashMesh.visible = flashP < 1;
      flashMesh.scale.setScalar(0.8 + flashP * radius * 1.1);
      flashMat.opacity = (1 - flashP) * (1 - flashP);

      const shockP = Math.min(1, elapsed / 0.9);
      shockMesh.visible = shockP < 1;
      shockUniforms.uProgress.value = shockP;

      craterUniforms.uTime.value = elapsed;
      craterUniforms.uAlpha.value =
        smoothstep(0.05, 0.28, elapsed) * (1 - smoothstep(duration * 0.62, duration, elapsed));

      // Fire-to-smoke explosion plumes
      const radiusScale = radius / 4.2;
      for (const puff of blastPlumes) {
        const localT = elapsed - puff.delay;
        const p = localT / puff.life;
        if (localT <= 0 || p >= 1) {
          puff.mesh.visible = false;
          continue;
        }
        puff.mesh.visible = true;
        const ease = 1 - Math.pow(1 - p, 2.3);
        const distR = (puff.baseRadius + puff.speed * ease) * radiusScale;
        puff.mesh.position.set(
          Math.cos(puff.angle) * distR,
          puff.elev + puff.riseSpeed * ease + p * 0.65,
          Math.sin(puff.angle) * distR
        );
        puff.uniforms.uTime.value = elapsed;
        puff.uniforms.uScale.value =
          (puff.minScale + (puff.maxScale - puff.minScale) * ease) * radiusScale;
        puff.uniforms.uRotation.value = puff.baseRot + localT * puff.spinSpeed;
        // Cool rapidly from blazing fireball (1.0) into glowing smoke (0.45) then dark soot (0.0)
        puff.uniforms.uHeat.value = Math.pow(1 - Math.min(1, p * 1.18), 1.6);
        puff.uniforms.uAlpha.value =
          smoothstep(0.0, 0.1, p) * (1 - smoothstep(0.45, 1.0, p)) * 0.92;
      }

      // Lingering rising crater smoke wisps
      const craterFadeOut = 1 - smoothstep(duration * 0.68, duration, elapsed);
      for (const puff of craterSmokePlumes) {
        const localT = elapsed - puff.delay;
        const p = localT / Math.max(0.5, puff.life);
        if (localT <= 0 || p >= 1) {
          puff.mesh.visible = false;
          continue;
        }
        puff.mesh.visible = true;
        const ease = 1 - Math.pow(1 - p, 1.8);
        const distR = puff.baseRadius + puff.speed * ease;
        puff.mesh.position.set(
          Math.cos(puff.angle) * distR,
          puff.elev + puff.riseSpeed * ease,
          Math.sin(puff.angle) * distR
        );
        puff.uniforms.uTime.value = elapsed;
        puff.uniforms.uScale.value = puff.minScale + (puff.maxScale - puff.minScale) * ease;
        puff.uniforms.uRotation.value = puff.baseRot + localT * puff.spinSpeed;
        puff.uniforms.uHeat.value = 0.28 * (1 - p);
        puff.uniforms.uAlpha.value =
          smoothstep(0.0, 0.2, p) * (1 - smoothstep(0.55, 1.0, p)) * craterFadeOut * 0.6;
      }

      dynamicLightIntensity = 11 * Math.pow(1 - Math.min(1, elapsed / 1.8), 1.8);

      return elapsed < duration;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      for (const mat of disposableMats) {
        mat.dispose();
      }
    },
  };
}
