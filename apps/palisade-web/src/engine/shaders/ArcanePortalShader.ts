import * as THREE from 'three';

const DEFAULT_PORTAL_MIN = new THREE.Vector3(-0.46, 0.1, -0.05);
const DEFAULT_PORTAL_MAX = new THREE.Vector3(0.46, 1.94, 0.05);

const DEFAULT_SURGE_MIN = new THREE.Vector3(-0.5, 0.14, -0.2);
const DEFAULT_SURGE_MAX = new THREE.Vector3(0.5, 1.98, 0.2);

const DEFAULT_WALL_MIN = new THREE.Vector3(-0.5, 0.0, -0.25);
const DEFAULT_WALL_MAX = new THREE.Vector3(0.5, 2.2, 0.25);

function computeBounds(
  geometry: THREE.BufferGeometry | undefined,
  fallbackMin: THREE.Vector3,
  fallbackMax: THREE.Vector3
): { min: THREE.Vector3; max: THREE.Vector3 } {
  if (!geometry) {
    return { min: fallbackMin.clone(), max: fallbackMax.clone() };
  }
  if (!geometry.boundingBox) {
    geometry.computeBoundingBox();
  }
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) {
    return { min: fallbackMin.clone(), max: fallbackMax.clone() };
  }
  return { min: box.min.clone(), max: box.max.clone() };
}

const POSITION_UV_VERTEX = /* glsl */ `
  uniform vec3 uBoundsMin;
  uniform vec3 uBoundsMax;
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vec2 span = max(uBoundsMax.xy - uBoundsMin.xy, vec2(0.0001));
    vUv = clamp((position.xy - uBoundsMin.xy) / span, 0.0, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PORTAL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpenAmount;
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  float electricArc(vec2 p, float freq, float speed, float seed) {
    float wobble = (fbm(vec2(p.y * freq + seed, uTime * speed + seed)) - 0.5) * 0.52;
    float dist = abs(p.x - wobble);
    return smoothstep(0.055, 0.0, dist);
  }

  void main() {
    // Centered coordinates spanning the arched/rectangular portal plane [-1..1]
    vec2 p = (vUv - 0.5) * 2.0;
    // Arched silhouette: rectangular lower half, gently rounded upper arch
    float archY = max(0.0, p.y - 0.25) / 0.75;
    float archDist = length(vec2(p.x, archY));
    float sideMask = 1.0 - smoothstep(0.92, 1.02, abs(p.x));
    float topBottomMask = (1.0 - smoothstep(0.92, 1.02, abs(p.y))) * (1.0 - smoothstep(0.96, 1.04, archDist));
    float shapeMask = sideMask * topBottomMask;
    if (shapeMask <= 0.01) {
      discard;
    }

    // Serene shimmering liquid-blue mystic water surface with undulating caustic ripples
    float r = length(p * vec2(1.0, 0.85));
    vec2 warp = vec2(
      fbm(p * 2.2 + vec2(uTime * 0.24, -uTime * 0.36)),
      fbm(p * 2.2 + vec2(-uTime * 0.32, uTime * 0.22) + 4.2)
    );
    vec2 liquidUv = p * 2.6 + (warp - 0.5) * 1.15;
    float flow1 = fbm(liquidUv - vec2(0.0, uTime * 0.55));
    float flow2 = fbm(liquidUv * 1.55 + vec2(uTime * 0.32, uTime * 0.42));
    float ripple = 0.5 + 0.5 * sin(r * 7.5 - uTime * 1.9 + flow1 * 4.2);
    float caustic = pow(clamp(flow1 * 0.55 + flow2 * 0.5, 0.0, 1.0), 1.6);
    float sheen = smoothstep(0.42, 0.82, flow1 * 0.5 + ripple * 0.5);

    // Subtle, delicate pale-blue/lavender electric filaments gliding lightly across the water
    float flicker1 = 0.35 + 0.65 * step(0.32, fract(sin(floor(uTime * 8.0) * 19.3) * 437.2));
    float flicker2 = 0.3 + 0.7 * step(0.38, fract(sin(floor(uTime * 10.5 + 2.7) * 31.7) * 291.8));
    float boltV = electricArc(p + (warp - 0.5) * 0.22, 3.6, 3.4, 1.7) * flicker1;
    float boltD = electricArc(vec2(p.x * 0.75 + p.y * 0.5, p.y * 0.8 - p.x * 0.45), 4.1, 4.1, 4.3) * flicker2;
    float electricity = clamp(boltV * 0.48 + boltD * 0.38, 0.0, 0.58);

    // Inner dissolve hole expands outward as gate opens (uOpenAmount: 0 -> 1)
    float holeRadius = mix(0.0, 1.32, clamp(uOpenAmount, 0.0, 1.0));
    float holeMask = smoothstep(holeRadius - 0.18, holeRadius + 0.08, r);
    float rimGlow = clamp(
      smoothstep(0.72, 0.98, abs(p.x)) + smoothstep(0.72, 0.98, archDist),
      0.0,
      1.0
    );
    float calmPulse = 0.9 + 0.1 * sin(uTime * 2.0 + r * 3.0);

    vec3 deepSapphire = vec3(0.11, 0.22, 0.54);
    vec3 liquidCobalt = mix(uColorPrimary, vec3(0.18, 0.42, 0.88), 0.5);
    vec3 aquaHighlight = mix(uColorSecondary, vec3(0.56, 0.79, 0.99), 0.55);
    vec3 delicateArc = vec3(0.78, 0.86, 1.0);

    vec3 col = mix(deepSapphire, liquidCobalt, clamp(flow1 * 0.75 + ripple * 0.32, 0.0, 1.0));
    col = mix(col, aquaHighlight, clamp(caustic * 0.55 + sheen * 0.35 + rimGlow * 0.38, 0.0, 1.0));
    col += delicateArc * electricity * 0.65;
    col *= calmPulse;

    float alpha = clamp(
      (0.70 + caustic * 0.14 + rimGlow * 0.14 + electricity * 0.18) * shapeMask * holeMask * (1.0 - uOpenAmount * 0.75),
      0.0,
      0.90
    );
    if (alpha < 0.03) {
      discard;
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

const ELECTRICAL_SURGE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpenAmount;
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
    // Derive perimeter coordinate from position-mapped UV so gltf-transform prune cannot flatten it.
    float horizDist = abs(vUv.x - 0.5) * 2.0;
    float symU = clamp(vUv.y * 0.75 + (1.0 - horizDist) * 0.35, 0.0, 1.0);

    // Gentle liquid-blue shimmer with soft, light electrical pulses rising up the arch
    float shimmer = 0.5 + 0.5 * sin(symU * 7.0 - uTime * 2.4);
    float surge1 = pow(max(0.0, sin(symU * 8.5 - uTime * 3.1)), 5.0);
    float crackle = noise(vec2(symU * 18.0 + horizDist * 4.0, uTime * 6.5));
    float arcLine = smoothstep(0.18, 0.0, abs(crackle - 0.5));

    float pulse = 0.78 + 0.22 * sin(uTime * 2.4 + symU * 3.5);
    float openDim = mix(1.0, 0.25, clamp(uOpenAmount, 0.0, 1.0));

    vec3 softAqua = mix(uColorSecondary, vec3(0.68, 0.85, 1.0), 0.45);
    vec3 col = mix(uColorPrimary * 0.9, uColorSecondary * 0.95, clamp(0.4 + shimmer * 0.35 + surge1 * 0.35, 0.0, 1.0));
    col = mix(col, softAqua, clamp(arcLine * 0.45 + surge1 * 0.25, 0.0, 1.0));
    col *= (0.78 + surge1 * 0.42 + arcLine * 0.28) * pulse * openDim;

    float alpha = clamp((0.30 + surge1 * 0.22 + arcLine * 0.14) * openDim, 0.0, 0.62);
    if (alpha < 0.02) {
      discard;
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

const WALL_LIGHTNING_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpenAmount;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p *= 2.1;
      a *= 0.5;
    }
    return v;
  }

  float electricBolt(float axis, float along, float freq, float speed, float seed) {
    float wobble = (fbm(vec2(along * freq + seed, uTime * speed + seed)) - 0.5) * 0.58;
    float d = abs(axis - wobble);
    return smoothstep(0.11, 0.0, d);
  }

  void main() {
    # Soft edge fade across the rune strip while keeping world-space phase unique per wall tile
    float phase = dot(vWorldPos.xz, vec2(1.73, 2.41));
    float sideSpan = abs(vLocalPos.x) > 0.001 ? vLocalPos.x : vLocalPos.z;
    vec2 p = vec2(sideSpan * 2.4, (vUv.y - 0.5) * 2.0);

    float flicker1 = 0.35 + 0.65 * step(0.22, fract(sin(floor(uTime * 11.0 + phase) * 19.3) * 437.2));
    float flicker2 = 0.3 + 0.7 * step(0.28, fract(sin(floor(uTime * 15.0 + phase * 1.4) * 31.7) * 291.8));

    // Crisp branching jagged lightning bolts crackling over the carved runes (never an opaque slab)
    float boltH1 = electricBolt(p.y, p.x + uTime * 0.48, 3.8, 5.4, 1.1 + phase) * flicker1;
    float boltH2 = electricBolt(p.y - 0.22, p.x - uTime * 0.42, 5.4, 7.1, 4.7 + phase) * flicker2;
    float boltD = electricBolt(p.x * 0.65 + p.y * 0.75, p.y * 1.6, 4.6, 6.2, 8.3 + phase) * flicker1;
    float crackle = clamp(boltH1 * 1.05 + boltH2 * 0.85 + boltD * 0.7, 0.0, 1.75);

    float breath = 0.72 + 0.28 * sin(uTime * 2.8 + phase);
    float surge = pow(max(0.0, sin(uTime * 3.4 - p.x * 2.6 + phase)), 6.0);
    float edgeMask = (1.0 - smoothstep(0.62, 1.0, abs((vUv.y - 0.5) * 2.0)))
      * (1.0 - smoothstep(0.75, 1.0, abs((vUv.x - 0.5) * 2.0)));

    vec3 electricWhite = mix(uColorSecondary, vec3(0.94, 0.99, 1.0), 0.82);
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(0.5 + breath * 0.3 + surge * 0.4, 0.0, 1.0));
    col = mix(col, electricWhite, clamp(crackle * 0.85 + surge * 0.45, 0.0, 1.0));
    col *= (0.8 + crackle * 1.45 + surge * 0.7) * breath * mix(1.0, 0.3, clamp(uOpenAmount, 0.0, 1.0));

    // Keep base wash very low so carved stone runes, roots, and crystals remain clearly visible
    float alpha = clamp((0.12 * breath + crackle * 0.82 + surge * 0.24) * edgeMask, 0.0, 0.96);
    if (alpha < 0.02) {
      discard;
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

export interface ArcanePortalHandle {
  readonly material: THREE.ShaderMaterial;
  setOpenAmount(amount: number): void;
  update(dtSeconds: number): void;
  dispose(): void;
}

function createArcaneShaderHandle(
  fragmentShader: string,
  colorPrimary: string,
  colorSecondary: string,
  blending: THREE.Blending,
  geometry: THREE.BufferGeometry | undefined,
  fallbackMin: THREE.Vector3,
  fallbackMax: THREE.Vector3
): ArcanePortalHandle {
  const bounds = computeBounds(geometry, fallbackMin, fallbackMax);
  const material = new THREE.ShaderMaterial({
    vertexShader: POSITION_UV_VERTEX,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending,
    uniforms: {
      uTime: { value: 0 },
      uOpenAmount: { value: 0 },
      uColorPrimary: { value: new THREE.Color(colorPrimary) },
      uColorSecondary: { value: new THREE.Color(colorSecondary) },
      uBoundsMin: { value: bounds.min },
      uBoundsMax: { value: bounds.max },
    },
  });

  return {
    material,
    setOpenAmount(amount: number) {
      material.uniforms.uOpenAmount.value = Math.max(0, Math.min(1, amount));
    },
    update(dtSeconds: number) {
      material.uniforms.uTime.value += dtSeconds;
    },
    dispose() {
      material.dispose();
    },
  };
}

/**
 * Swirling blue/cyan mystic energy vortex shader with crackling interior electricity
 * for the Tier 3 Arcane Gate portal. Derives coordinates from vertex positions so
 * untextured optimized GLBs without TEXCOORD_0 animate reliably.
 */
export function createArcanePortalMaterial(
  colorPrimary = '#2563eb',
  colorSecondary = '#38bdf8',
  geometry?: THREE.BufferGeometry
): ArcanePortalHandle {
  return createArcaneShaderHandle(
    PORTAL_FRAGMENT,
    colorPrimary,
    colorSecondary,
    THREE.NormalBlending,
    geometry,
    DEFAULT_PORTAL_MIN,
    DEFAULT_PORTAL_MAX
  );
}

/**
 * Light electrical surge shader for the glowing inner arch trim of the Tier 3 Arcane Gate.
 */
export function createArcaneElectricalSurgeMaterial(
  colorPrimary = '#2563eb',
  colorSecondary = '#38bdf8',
  geometry?: THREE.BufferGeometry
): ArcanePortalHandle {
  return createArcaneShaderHandle(
    ELECTRICAL_SURGE_FRAGMENT,
    colorPrimary,
    colorSecondary,
    THREE.AdditiveBlending,
    geometry,
    DEFAULT_SURGE_MIN,
    DEFAULT_SURGE_MAX
  );
}

/**
 * Animated electric-blue arcane lightning shader for the Enchanted Wall's glowing rune
 * strips and crystal accents. Uses world-space phase offsets so neighboring wall tiles
 * crackle organically instead of flashing identically in lockstep.
 */
export function createArcaneWallLightningMaterial(
  colorPrimary = '#2563eb',
  colorSecondary = '#38bdf8',
  geometry?: THREE.BufferGeometry
): ArcanePortalHandle {
  return createArcaneShaderHandle(
    WALL_LIGHTNING_FRAGMENT,
    colorPrimary,
    colorSecondary,
    THREE.AdditiveBlending,
    geometry,
    DEFAULT_WALL_MIN,
    DEFAULT_WALL_MAX
  );
}
