import * as THREE from 'three';
import type { MapObjectCrystalSpinGlowSpec } from '@average.dev/palisade-shared';

const DEFAULT_PIVOT_Y = 1.39;
const DEFAULT_HALF_HEIGHT = 0.26;
const DEFAULT_HOVER_OFFSET = 0.085;
const DEFAULT_TILT_AMPLITUDE = 0.045;
const DEFAULT_CRADLE_GLOW_Y = 1.142;

const CRYSTAL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPivot;
  uniform float uMinY;
  uniform float uMaxY;
  uniform float uSpinSpeed;
  uniform float uBobAmp;
  uniform float uBobSpeed;
  uniform float uHoverOffset;
  uniform float uTiltAmp;

  varying vec3 vWorldPos;
  varying float vHeightNorm;
  varying float vPhase;
  varying float vSpeedScale;

  float _cHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float phase = 0.0;
    float speedScale = 1.0;
    vec2 _key = vec2(modelMatrix[3].x, modelMatrix[3].z);
    #ifdef USE_INSTANCING
      _key = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
    #endif
    phase = _cHash(_key) * 6.2831853;
    speedScale = 0.82 + _cHash(_key + vec2(19.7, 37.3)) * 0.36;

    vec3 rel = position - uPivot;

    // Spin around local Y axis
    float angle = uTime * uSpinSpeed * speedScale + phase;
    float cs = cos(angle);
    float sn = sin(angle);
    rel = vec3(
      rel.x * cs + rel.z * sn,
      rel.y,
      -rel.x * sn + rel.z * cs
    );

    // Subtle magic levitation precession tilt
    float tiltX = sin(uTime * uBobSpeed * speedScale * 0.65 + phase) * uTiltAmp;
    float cx = cos(tiltX);
    float sx = sin(tiltX);
    rel = vec3(
      rel.x,
      rel.y * cx - rel.z * sx,
      rel.y * sx + rel.z * cx
    );

    float tiltZ = cos(uTime * uBobSpeed * speedScale * 0.55 + phase * 1.3) * uTiltAmp;
    float cz = cos(tiltZ);
    float sz = sin(tiltZ);
    rel = vec3(
      rel.x * cz - rel.y * sz,
      rel.x * sz + rel.y * cz,
      rel.z
    );

    float bob = uHoverOffset + sin(uTime * uBobSpeed * speedScale + phase) * uBobAmp;
    vec3 animatedLocal = uPivot + rel + vec3(0.0, bob, 0.0);

    vec4 worldPos4;
    #ifdef USE_INSTANCING
      worldPos4 = modelMatrix * instanceMatrix * vec4(animatedLocal, 1.0);
    #else
      worldPos4 = modelMatrix * vec4(animatedLocal, 1.0);
    #endif

    vWorldPos = worldPos4.xyz;
    vHeightNorm = clamp((position.y - uMinY) / max(0.05, uMaxY - uMinY), 0.0, 1.0);
    vPhase = phase;
    vSpeedScale = speedScale;
    gl_Position = projectionMatrix * viewMatrix * worldPos4;
  }
`;

const CRYSTAL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBobSpeed;
  uniform vec3 uCoreColor;
  uniform vec3 uFacetTint;
  uniform vec3 uRimColor;
  uniform float uGlowIntensity;

  varying vec3 vWorldPos;
  varying float vHeightNorm;
  varying float vPhase;
  varying float vSpeedScale;

  void main() {
    vec3 rawN = cross(dFdx(vWorldPos), dFdy(vWorldPos));
    vec3 N = normalize(length(rawN) > 1e-6 ? rawN : vec3(0.0, 1.0, 0.0));
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec3 L1 = normalize(vec3(0.55, 0.78, 0.42));
    vec3 L2 = normalize(vec3(-0.62, 0.35, -0.68));

    float keyWrap = clamp(dot(N, L1) * 0.5 + 0.5, 0.0, 1.0);
    float fillWrap = clamp(dot(N, L2) * 0.5 + 0.5, 0.0, 1.0);
    float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 20.0);
    float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 10.0) * 0.35;
    float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.1);
    float pulse = 0.90 + 0.13 * sin(uTime * uBobSpeed * vSpeedScale + vPhase * 1.3);
    float shimmer = 0.5 + 0.5 * sin(vHeightNorm * 7.5 - uTime * 2.6 * vSpeedScale + vPhase);

    vec3 facetBase = mix(uRimColor * 0.62, uFacetTint * 1.05, smoothstep(0.12, 0.92, keyWrap));
    facetBase += uRimColor * fillWrap * 0.18;
    // Subtle luminous inner heart near waist/upper facets
    float heart = smoothstep(0.08, 0.78, vHeightNorm);
    vec3 col = mix(facetBase, uCoreColor * 0.95, heart * 0.28 + shimmer * 0.07);
    // Rim Fresnel & sharp rotating facet specular catchlights (selective HDR bloom triggers)
    col += uCoreColor * (fresnel * 0.55 + spec1 * 0.95 + spec2 * 0.32);
    col *= uGlowIntensity * pulse;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const HALO_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPivot;
  uniform float uBobAmp;
  uniform float uBobSpeed;
  uniform float uHoverOffset;
  uniform float uHaloRadius;

  varying vec2 vUv;
  varying float vPhase;
  varying float vSpeedScale;

  float _hHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float phase = 0.0;
    float speedScale = 1.0;
    float instScale = 1.0;
    vec3 worldOrigin;
    vec2 _key = vec2(modelMatrix[3].x, modelMatrix[3].z);
    #ifdef USE_INSTANCING
      _key = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
      instScale = length(vec3(instanceMatrix[0].x, instanceMatrix[0].y, instanceMatrix[0].z));
      worldOrigin = (modelMatrix * instanceMatrix * vec4(uPivot, 1.0)).xyz;
    #else
      worldOrigin = (modelMatrix * vec4(uPivot, 1.0)).xyz;
    #endif
    phase = _hHash(_key) * 6.2831853;
    speedScale = 0.82 + _hHash(_key + vec2(19.7, 37.3)) * 0.36;

    float bob = uHoverOffset + sin(uTime * uBobSpeed * speedScale + phase) * uBobAmp;
    vec4 mvCenter = viewMatrix * vec4(worldOrigin + vec3(0.0, bob * instScale, 0.0), 1.0);
    // Nudge slightly toward camera to clear crystal waist while letting pillars/players occlude
    mvCenter.z += 0.24 * instScale;
    mvCenter.xy += position.xy * (uHaloRadius * 2.0 * instScale);

    vUv = uv;
    vPhase = phase;
    vSpeedScale = speedScale;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpinSpeed;
  uniform float uBobSpeed;
  uniform vec3 uCoreColor;
  uniform vec3 uHaloColor;

  varying vec2 vUv;
  varying float vPhase;
  varying float vSpeedScale;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r >= 1.0) discard;

    float angle = atan(p.y, p.x);
    float coreVeil = exp(-r * r * 6.0) * 0.26;
    float softAura = pow(1.0 - r, 2.5) * 0.44;
    float starRays = pow(max(0.0, cos(angle * 4.0 - uTime * uSpinSpeed * vSpeedScale * 0.6 + vPhase)), 6.0)
      * exp(-r * 3.2) * 0.22;
    float pulse = 0.88 + 0.14 * sin(uTime * uBobSpeed * vSpeedScale + vPhase * 1.3);
    float alpha = (coreVeil + softAura + starRays) * pulse;
    vec3 col = mix(uHaloColor, uCoreColor, exp(-r * r * 3.5)) * (alpha * 1.25);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const POOL_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPoolMeta;

  varying vec2 vUv;
  varying float vPhase;
  varying vec3 vPoolMeta;

  void main() {
    float phase = 0.0;
    vec4 worldPos4;
    #ifdef USE_INSTANCING
      phase = instanceMatrix[3].x * 0.73 + instanceMatrix[3].z * 1.19;
      worldPos4 = modelMatrix * instanceMatrix * vec4(position, 1.0);
    #else
      worldPos4 = modelMatrix * vec4(position, 1.0);
    #endif

    vUv = uv;
    vPhase = phase;
    vPoolMeta = aPoolMeta;
    gl_Position = projectionMatrix * viewMatrix * worldPos4;
  }
`;

const POOL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpinSpeed;
  uniform float uBobSpeed;
  uniform vec3 uCoreColor;
  uniform vec3 uHaloColor;

  varying vec2 vUv;
  varying float vPhase;
  varying vec3 vPoolMeta;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r >= 1.0) discard;

    float intensity = vPoolMeta.x;
    float causticMix = vPoolMeta.y;
    float falloffPow = vPoolMeta.z;

    float angle = atan(p.y, p.x);
    float falloff = pow(1.0 - r, falloffPow);
    float caustic = 1.0 - causticMix
      + causticMix * (0.5 + 0.5 * cos(angle * 6.0 - uTime * uSpinSpeed + vPhase));
    float pulse = 0.88 + 0.14 * sin(uTime * uBobSpeed + vPhase * 1.3);
    float alpha = falloff * caustic * intensity * pulse;
    vec3 col = mix(uHaloColor, uCoreColor, exp(-r * r * 4.5)) * (alpha * 1.35);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface CrystalSpinMaterialHandle {
  readonly material: THREE.ShaderMaterial;
  readonly uTime: { value: number };
  readonly pivot: THREE.Vector3;
}

export interface CrystalInstanceTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
  readonly scale: number;
}

export interface CrystalLightHaloBatch {
  readonly group: THREE.Group;
  readonly uTime: { value: number };
  readonly meshCount: number;
  readonly dispose: () => void;
}

/**
 * Creates an instancing-capable GPU shader material that spins, tilts, and levitates
 * a faceted low-poly crystal mesh around its local pivot with crisp rotating facet
 * catchlights, Fresnel rim shading, and Bloom-friendly selective HDR glow.
 */
export function createCrystalSpinMaterial(
  spec: MapObjectCrystalSpinGlowSpec,
  geometry?: THREE.BufferGeometry
): CrystalSpinMaterialHandle {
  const pivot = new THREE.Vector3(0, spec.pivotY ?? DEFAULT_PIVOT_Y, 0);
  let minY = pivot.y - DEFAULT_HALF_HEIGHT;
  let maxY = pivot.y + DEFAULT_HALF_HEIGHT;

  if (geometry) {
    if (!geometry.boundingBox) {
      geometry.computeBoundingBox();
    }
    const box = geometry.boundingBox;
    if (box && !box.isEmpty()) {
      const center = new THREE.Vector3();
      box.getCenter(center);
      pivot.set(center.x, spec.pivotY ?? center.y, center.z);
      minY = box.min.y;
      maxY = box.max.y;
    }
  }

  const uTime = { value: 0 };
  const material = new THREE.ShaderMaterial({
    name: `CrystalSpinGlow_${spec.materialNameContains}`,
    vertexShader: CRYSTAL_VERTEX_SHADER,
    fragmentShader: CRYSTAL_FRAGMENT_SHADER,
    uniforms: {
      uTime,
      uPivot: { value: pivot.clone() },
      uMinY: { value: minY },
      uMaxY: { value: Math.max(minY + 0.05, maxY) },
      uSpinSpeed: { value: spec.spinSpeed },
      uBobAmp: { value: spec.bobAmplitude },
      uBobSpeed: { value: spec.bobSpeed },
      uHoverOffset: { value: spec.hoverOffset ?? DEFAULT_HOVER_OFFSET },
      uTiltAmp: { value: spec.tiltAmplitude ?? DEFAULT_TILT_AMPLITUDE },
      uCoreColor: { value: new THREE.Color(spec.coreColorHex) },
      uFacetTint: { value: new THREE.Color(spec.facetTintHex) },
      uRimColor: { value: new THREE.Color(spec.rimColorHex) },
      uGlowIntensity: { value: spec.glowIntensity },
    },
    side: THREE.FrontSide,
    toneMapped: true,
  });

  return { material, uTime, pivot };
}

interface PoolQuadSpec {
  readonly y: number;
  readonly halfSize: number;
  readonly intensity: number;
  readonly causticMix: number;
  readonly falloffPow: number;
}

function createCombinedPoolGeometry(quads: readonly PoolQuadSpec[]): THREE.BufferGeometry {
  const vertexCount = quads.length * 4;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const poolMeta = new Float32Array(vertexCount * 3);
  const indices: number[] = [];

  for (let q = 0; q < quads.length; q += 1) {
    const spec = quads[q];
    const h = spec.halfSize;
    const y = spec.y;
    const vBase = q * 4;

    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [-h, -h, 0, 0],
      [h, -h, 1, 0],
      [h, h, 1, 1],
      [-h, h, 0, 1],
    ];

    for (let c = 0; c < 4; c += 1) {
      const [cx, cz, u, v] = corners[c];
      const idx = vBase + c;
      positions[idx * 3 + 0] = cx;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = cz;

      uvs[idx * 2 + 0] = u;
      uvs[idx * 2 + 1] = v;

      poolMeta[idx * 3 + 0] = spec.intensity;
      poolMeta[idx * 3 + 1] = spec.causticMix;
      poolMeta[idx * 3 + 2] = spec.falloffPow;
    }

    // CCW winding when viewed from +Y
    indices.push(vBase, vBase + 2, vBase + 1, vBase, vBase + 3, vBase + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aPoolMeta', new THREE.BufferAttribute(poolMeta, 3));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Builds up to two lightweight additive `InstancedMesh` light effects synced to the
 * spinning crystal without allocating dynamic `THREE.PointLight`s:
 * 1. Camera-facing soft volumetric halo billboard with rotating star rays.
 * 2. Horizontal cradle caustic pool + subtle ground bounce-light pool.
 */
export function createCrystalLightHaloBatch(
  spec: MapObjectCrystalSpinGlowSpec,
  pivot: THREE.Vector3,
  transforms: readonly CrystalInstanceTransform[]
): CrystalLightHaloBatch {
  const group = new THREE.Group();
  group.name = 'CrystalLightHaloBatch';
  const uTime = { value: 0 };
  const disposables: Array<{ dispose: () => void }> = [];
  let meshCount = 0;

  if (transforms.length === 0) {
    return {
      group,
      uTime,
      meshCount: 0,
      dispose: () => undefined,
    };
  }

  const coreColor = new THREE.Color(spec.coreColorHex);
  const haloColor = new THREE.Color(spec.haloColorHex ?? spec.facetTintHex);
  const dummy = new THREE.Object3D();

  const populateInstances = (mesh: THREE.InstancedMesh): void => {
    for (let i = 0; i < transforms.length; i += 1) {
      const t = transforms[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  const haloRadius = spec.haloRadius ?? 0;
  if (haloRadius > 0) {
    const haloGeo = new THREE.PlaneGeometry(1, 1);
    const haloMat = new THREE.ShaderMaterial({
      name: `CrystalHaloBillboard_${spec.materialNameContains}`,
      vertexShader: HALO_VERTEX_SHADER,
      fragmentShader: HALO_FRAGMENT_SHADER,
      uniforms: {
        uTime,
        uPivot: { value: pivot.clone() },
        uSpinSpeed: { value: spec.spinSpeed },
        uBobAmp: { value: spec.bobAmplitude },
        uBobSpeed: { value: spec.bobSpeed },
        uHoverOffset: { value: spec.hoverOffset ?? DEFAULT_HOVER_OFFSET },
        uHaloRadius: { value: haloRadius },
        uCoreColor: { value: coreColor.clone() },
        uHaloColor: { value: haloColor.clone() },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      toneMapped: true,
    });

    const haloMesh = new THREE.InstancedMesh(haloGeo, haloMat, transforms.length);
    haloMesh.name = 'CrystalHaloBillboard';
    haloMesh.frustumCulled = false;
    haloMesh.castShadow = false;
    haloMesh.receiveShadow = false;
    haloMesh.renderOrder = 2;
    populateInstances(haloMesh);

    group.add(haloMesh);
    disposables.push(haloGeo, haloMat, haloMesh);
    meshCount += 1;
  }

  const poolQuads: PoolQuadSpec[] = [];
  const cradleRadius = spec.cradleGlowRadius ?? 0;
  if (cradleRadius > 0) {
    poolQuads.push({
      y: spec.cradleGlowY ?? DEFAULT_CRADLE_GLOW_Y,
      halfSize: cradleRadius,
      intensity: 0.58,
      causticMix: 0.22,
      falloffPow: 2.0,
    });
  }
  const groundRadius = spec.groundGlowRadius ?? 0;
  if (groundRadius > 0) {
    poolQuads.push({
      y: 0.025,
      halfSize: groundRadius,
      intensity: 0.2,
      causticMix: 0.08,
      falloffPow: 2.4,
    });
  }

  if (poolQuads.length > 0) {
    const poolGeo = createCombinedPoolGeometry(poolQuads);
    const poolMat = new THREE.ShaderMaterial({
      name: `CrystalLightPools_${spec.materialNameContains}`,
      vertexShader: POOL_VERTEX_SHADER,
      fragmentShader: POOL_FRAGMENT_SHADER,
      uniforms: {
        uTime,
        uSpinSpeed: { value: spec.spinSpeed },
        uBobSpeed: { value: spec.bobSpeed },
        uCoreColor: { value: coreColor.clone() },
        uHaloColor: { value: haloColor.clone() },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: true,
    });

    const poolMesh = new THREE.InstancedMesh(poolGeo, poolMat, transforms.length);
    poolMesh.name = 'CrystalLightPools';
    poolMesh.frustumCulled = false;
    poolMesh.castShadow = false;
    poolMesh.receiveShadow = false;
    poolMesh.renderOrder = 1;
    populateInstances(poolMesh);

    group.add(poolMesh);
    disposables.push(poolGeo, poolMat, poolMesh);
    meshCount += 1;
  }

  return {
    group,
    uTime,
    meshCount,
    dispose: () => {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
