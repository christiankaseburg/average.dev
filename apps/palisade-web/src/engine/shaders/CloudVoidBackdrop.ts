import * as THREE from 'three';

interface CloudPuffSeed {
  angle: number;
  radius: number;
  y: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  orbitSpeed: number;
  phase: number;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uVoidColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;

    vec3 col;
    if (h >= 0.0) {
      float tMid = smoothstep(0.0, 0.38, h);
      float tTop = smoothstep(0.28, 0.92, h);
      col = mix(uHorizonColor, uMidSkyColor, tMid);
      col = mix(col, uZenithColor, tTop);
    } else {
      float tDown = smoothstep(0.0, -0.58, h);
      col = mix(uHorizonColor, uVoidColor, tDown);
    }

    float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * (pow(sunAmt, 28.0) * 0.35 + pow(sunAmt, 220.0) * 0.85);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const CLOUD_LAYER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CLOUD_LAYER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uOpacity;
  uniform float uDriftSpeed;
  uniform vec2 uDriftDir;
  uniform vec3 uCrestColor;
  uniform vec3 uShadowColor;
  uniform vec3 uVoidTint;
  uniform float uVoidInnerFade;
  uniform vec2 uSunOffsetPerMeter;
  uniform float uLayerDepth;
  uniform float uIslandRadius;
  uniform float uCloudShadowStrength;
  uniform vec3 uDistanceShadowTint;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * valueNoise(p);
      p = rot * p * 2.04;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    float dist = length(vWorldPos.xz);
    float edgeFade = 1.0 - smoothstep(105.0, 180.0, dist);
    if (edgeFade <= 0.002) {
      discard;
    }

    vec2 p = vWorldPos.xz * uScale + uDriftDir * (uTime * uDriftSpeed);
    float swirl = fbm(p * 0.55 + vec2(uTime * 0.015, -uTime * 0.011));
    float density = fbm(p + vec2(swirl * 1.4, -swirl * 1.1));
    float billow = smoothstep(0.32, 0.78, density);

    // Subtle directional sunlit highlight from the NE sun
    float litSample = fbm(p + vec2(0.26, 0.22) + vec2(swirl * 1.4, -swirl * 1.1));
    float lit = clamp((density - litSample) * 2.6 + 0.55, 0.0, 1.0);
    vec3 cloudColor = mix(uShadowColor, uCrestColor, lit);

    // Deep luminous abyss undertone beneath the floating arena
    float centerDepth = 1.0 - smoothstep(8.0, 44.0, dist);
    cloudColor = mix(cloudColor, uVoidTint, centerDepth * uVoidInnerFade);

    // Projected directional drop shadow cast by the floating island onto cloud strata below
    if (uCloudShadowStrength > 0.001) {
      vec2 shadowCenter = uSunOffsetPerMeter * uLayerDepth;
      float penumbra = 3.2 + uLayerDepth * 0.65;
      float shadowDist = length(vWorldPos.xz - shadowCenter);
      float islandShadow = 1.0 - smoothstep(uIslandRadius * 0.72, uIslandRadius + penumbra, shadowDist);
      float strataAtten = clamp(1.0 - (uLayerDepth - 4.0) / 18.0, 0.35, 1.0);
      cloudColor = mix(cloudColor, uDistanceShadowTint, islandShadow * uCloudShadowStrength * strataAtten);
    }

    // Subtle aerial horizon haze darkening far beyond the arena rim
    float horizonShadow = smoothstep(58.0, 165.0, dist) * 0.16;
    cloudColor = mix(cloudColor, uDistanceShadowTint, horizonShadow);

    float alpha = billow * edgeFade * uOpacity;
    if (alpha <= 0.01) {
      discard;
    }
    gl_FragColor = vec4(cloudColor, alpha);
  }
`;

function createCloudPuffSeeds(count: number): CloudPuffSeed[] {
  const seeds: CloudPuffSeed[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count);
    const pseudoA = Math.sin(i * 12.9898) * 43758.5453;
    const pseudoB = Math.sin(i * 78.233) * 19453.21;
    const fracA = pseudoA - Math.floor(pseudoA);
    const fracB = pseudoB - Math.floor(pseudoB);
    seeds.push({
      angle: t * Math.PI * 2 + fracA * 0.45,
      radius: 22 + fracB * 64,
      y: -6.2 - fracA * 12.5,
      scaleX: 4.5 + fracB * 7.5,
      scaleY: 1.4 + fracA * 2.1,
      scaleZ: 3.8 + fracB * 5.8,
      orbitSpeed: 0.012 + fracA * 0.018,
      phase: fracB * Math.PI * 2,
    });
  }
  return seeds;
}

export interface CloudVoidBackdropOptions {
  readonly deckRadiusMeters?: number;
  readonly cloudShadowStrength?: number;
  readonly distanceShadowTint?: string;
}

/**
 * Multi-layer sunlit Mediterranean sky dome + parallax FBM cloud-void shaders
 * + drifting 3D low-poly cloud puffs beneath floating duel arenas.
 */
export class CloudVoidBackdrop {
  readonly group: THREE.Group;

  private readonly cloudUniforms: Array<{ uTime: { value: number } }> = [];
  private readonly cloudPuffs: THREE.InstancedMesh;
  private readonly puffSeeds: CloudPuffSeed[];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly tempMatrix = new THREE.Matrix4();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempEuler = new THREE.Euler();
  private elapsedSeconds = 0;

  constructor(
    sunPosition: readonly [number, number, number] = [18, 28, 16],
    options: CloudVoidBackdropOptions = {}
  ) {
    this.group = new THREE.Group();
    this.group.name = 'CloudVoidBackdrop';
    const islandRadius = options.deckRadiusMeters ?? 10.6;
    const cloudShadowStrength = options.cloudShadowStrength ?? 0.52;
    const distanceShadowColor = new THREE.Color(options.distanceShadowTint ?? '#4a648a');
    const sunY = Math.max(4, Math.abs(sunPosition[1]));
    const sunOffsetPerMeter = new THREE.Vector2(-sunPosition[0] / sunY, -sunPosition[2] / sunY);

    // 1. Atmospheric sky gradient dome
    const skyGeo = new THREE.SphereGeometry(210, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color('#2d6cb0') },
        uMidSkyColor: { value: new THREE.Color('#8bc1e8') },
        uHorizonColor: { value: new THREE.Color('#f4e2c6') },
        uVoidColor: { value: new THREE.Color('#9ab6d4') },
        uSunDir: {
          value: new THREE.Vector3(sunPosition[0], sunPosition[1], sunPosition[2]).normalize(),
        },
        uSunColor: { value: new THREE.Color('#fff5d6') },
      },
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.name = 'CloudVoidSkyDome';
    skyMesh.renderOrder = -10;
    this.group.add(skyMesh);
    this.disposables.push(skyGeo, skyMat);

    // 2. Three parallax FBM billowing cloud sea strata forming the ring-out void
    const cloudGeo = new THREE.CircleGeometry(185, 48);
    cloudGeo.rotateX(-Math.PI / 2);
    this.disposables.push(cloudGeo);

    const layerConfigs = [
      {
        y: -4.2,
        scale: 0.036,
        opacity: 0.36,
        driftSpeed: 0.065,
        driftDir: new THREE.Vector2(1.0, 0.32),
        crest: '#fffaf0',
        shadow: '#9ab4cf',
        voidTint: '#dceeff',
        voidInnerFade: 0.2,
      },
      {
        y: -8.6,
        scale: 0.025,
        opacity: 0.68,
        driftSpeed: 0.042,
        driftDir: new THREE.Vector2(0.75, -0.58),
        crest: '#f7efe1',
        shadow: '#7c99ba',
        voidTint: '#bdd5ec',
        voidInnerFade: 0.28,
      },
      {
        y: -13.6,
        scale: 0.017,
        opacity: 0.94,
        driftSpeed: 0.024,
        driftDir: new THREE.Vector2(-0.55, 0.72),
        crest: '#e8eff7',
        shadow: '#6580a2',
        voidTint: '#90acc9',
        voidInnerFade: 0.35,
      },
    ];

    for (let i = 0; i < layerConfigs.length; i += 1) {
      const cfg = layerConfigs[i];
      const uniforms = {
        uTime: { value: i * 11.4 },
        uScale: { value: cfg.scale },
        uOpacity: { value: cfg.opacity },
        uDriftSpeed: { value: cfg.driftSpeed },
        uDriftDir: { value: cfg.driftDir },
        uCrestColor: { value: new THREE.Color(cfg.crest) },
        uShadowColor: { value: new THREE.Color(cfg.shadow) },
        uVoidTint: { value: new THREE.Color(cfg.voidTint) },
        uVoidInnerFade: { value: cfg.voidInnerFade },
        uSunOffsetPerMeter: { value: sunOffsetPerMeter },
        uLayerDepth: { value: Math.abs(cfg.y) },
        uIslandRadius: { value: islandRadius },
        uCloudShadowStrength: { value: cloudShadowStrength },
        uDistanceShadowTint: { value: distanceShadowColor },
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: CLOUD_LAYER_VERTEX_SHADER,
        fragmentShader: CLOUD_LAYER_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms,
      });
      const plane = new THREE.Mesh(cloudGeo, mat);
      plane.name = `CloudVoidStratum_${i}`;
      plane.position.y = cfg.y;
      plane.renderOrder = -8 + i;
      this.group.add(plane);
      this.cloudUniforms.push(uniforms);
      this.disposables.push(mat);
    }

    // 3. Low-poly drifting 3D cloud puffs framing the floating ruins silhouette
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    const puffMat = new THREE.MeshStandardMaterial({
      color: '#f4efe6',
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0.86,
    });
    this.puffSeeds = createCloudPuffSeeds(28);
    this.cloudPuffs = new THREE.InstancedMesh(puffGeo, puffMat, this.puffSeeds.length);
    this.cloudPuffs.name = 'CloudVoidPuffs';
    this.cloudPuffs.receiveShadow = false;
    this.cloudPuffs.castShadow = false;
    this.group.add(this.cloudPuffs);
    this.disposables.push(puffGeo, puffMat);

    this.updatePuffMatrices();
  }

  update(dtSeconds: number): void {
    if (dtSeconds <= 0 || !Number.isFinite(dtSeconds)) {
      return;
    }
    this.elapsedSeconds += dtSeconds;
    for (let i = 0; i < this.cloudUniforms.length; i += 1) {
      this.cloudUniforms[i].uTime.value += dtSeconds;
    }
    this.updatePuffMatrices();
  }

  dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
    this.cloudUniforms.length = 0;
  }

  private updatePuffMatrices(): void {
    for (let i = 0; i < this.puffSeeds.length; i += 1) {
      const s = this.puffSeeds[i];
      const angle = s.angle + this.elapsedSeconds * s.orbitSpeed;
      const bob = Math.sin(this.elapsedSeconds * 0.45 + s.phase) * 0.55;
      this.tempPos.set(Math.cos(angle) * s.radius, s.y + bob, Math.sin(angle) * s.radius);
      this.tempEuler.set(0, -angle, 0);
      this.tempQuat.setFromEuler(this.tempEuler);
      this.tempScale.set(s.scaleX, s.scaleY, s.scaleZ);
      this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
      this.cloudPuffs.setMatrixAt(i, this.tempMatrix);
    }
    this.cloudPuffs.instanceMatrix.needsUpdate = true;
  }
}
