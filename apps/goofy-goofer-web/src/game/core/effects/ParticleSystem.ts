import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
  type Camera,
  type PerspectiveCamera,
} from 'three';

/**
 * Pooled GPU point-sprite particle system: ONE draw call, fixed capacity, no allocations after
 * construction. Used by snow puffs, cocoa splashes, confetti and sparkles.
 */
export interface BurstConfig {
  count: number;
  /** Horizontal launch speed range (m/s). */
  speed: readonly [number, number];
  /** Extra vertical launch speed range (m/s). */
  up: readonly [number, number];
  /** Lifetime range (s). */
  life: readonly [number, number];
  /** Point size range (metres in world space). */
  size: readonly [number, number];
  /** Flat [r,g,b,r,g,b...] palette in linear space (see `makePalette`). */
  palette: Float32Array;
  /** Spawn jitter radius around the origin (m). */
  radius: number;
  /** Size multiplier reached at end of life (1 = constant). */
  grow: number;
}

export interface ParticleSystemOptions {
  gravity: number;
  drag: number;
}

export function makePalette(hexColors: readonly string[]): Float32Array {
  const out = new Float32Array(hexColors.length * 3);
  const c = new Color();
  hexColors.forEach((hex, i) => {
    c.set(hex);
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  });
  return out;
}

const VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    float edge = smoothstep(0.25, 0.14, d);
    gl_FragColor = vec4(vColor, vAlpha * edge);
    #include <colorspace_fragment>
  }
`;

function rand(range: readonly [number, number]): number {
  return range[0] + Math.random() * (range[1] - range[0]);
}

export class ParticleSystem {
  readonly points: Points;
  readonly capacity: number;
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;
  private readonly baseSizes: Float32Array;
  private readonly growth: Float32Array;
  private readonly velocities: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private next = 0;
  private live = 0;
  private dirty = false;

  constructor(
    capacity: number,
    private readonly options: ParticleSystemOptions,
  ) {
    this.capacity = Math.max(1, Math.floor(capacity));
    const n = this.capacity;
    this.positions = new Float32Array(n * 3);
    this.colors = new Float32Array(n * 3);
    this.sizes = new Float32Array(n);
    this.alphas = new Float32Array(n);
    this.baseSizes = new Float32Array(n);
    this.growth = new Float32Array(n);
    this.velocities = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);

    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute('aColor', new BufferAttribute(this.colors, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute('aSize', new BufferAttribute(this.sizes, 1).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute('aAlpha', new BufferAttribute(this.alphas, 1).setUsage(DynamicDrawUsage));
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  get liveCount(): number {
    return this.live;
  }

  /** Pixels-per-metre factor at distance 1 for the current viewport + camera. */
  setViewport(heightPx: number, pixelRatio: number, camera: Camera): void {
    const fov = (camera as PerspectiveCamera).fov ?? 50;
    const scale = (heightPx * pixelRatio) / (2 * Math.tan((fov * Math.PI) / 360));
    this.material.uniforms.uScale.value = scale;
  }

  emit(x: number, y: number, z: number, cfg: BurstConfig): void {
    const paletteSize = Math.max(1, Math.floor(cfg.palette.length / 3));
    for (let k = 0; k < cfg.count; k += 1) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      if (this.life[i] <= 0) this.live += 1;

      const angle = Math.random() * Math.PI * 2;
      const speed = rand(cfg.speed);
      const r = Math.random() * cfg.radius;
      this.positions[i * 3] = x + Math.cos(angle) * r;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = z + Math.sin(angle) * r;
      this.velocities[i * 3] = Math.cos(angle) * speed;
      this.velocities[i * 3 + 1] = rand(cfg.up);
      this.velocities[i * 3 + 2] = Math.sin(angle) * speed;
      const life = rand(cfg.life);
      this.life[i] = life;
      this.maxLife[i] = life;
      const c = Math.floor(Math.random() * paletteSize) * 3;
      this.colors[i * 3] = cfg.palette[c];
      this.colors[i * 3 + 1] = cfg.palette[c + 1];
      this.colors[i * 3 + 2] = cfg.palette[c + 2];
      this.baseSizes[i] = rand(cfg.size);
      this.growth[i] = cfg.grow;
      this.sizes[i] = this.baseSizes[i];
      this.alphas[i] = 1;
    }
    this.dirty = true;
  }

  update(dt: number): void {
    if (this.live === 0 && !this.dirty) return;
    const { gravity, drag } = this.options;
    const damp = Math.max(0, 1 - drag * dt);
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        this.live -= 1;
        continue;
      }
      const o = i * 3;
      this.velocities[o + 1] -= gravity * dt;
      this.velocities[o] *= damp;
      this.velocities[o + 1] *= damp;
      this.velocities[o + 2] *= damp;
      this.positions[o] += this.velocities[o] * dt;
      this.positions[o + 1] += this.velocities[o + 1] * dt;
      this.positions[o + 2] += this.velocities[o + 2] * dt;
      const ratio = this.life[i] / this.maxLife[i];
      this.alphas[i] = Math.min(1, ratio * 2.2);
      this.sizes[i] = this.baseSizes[i] * (1 + (this.growth[i] - 1) * (1 - ratio));
    }
    this.markUpdated();
    this.dirty = this.live > 0;
  }

  private markUpdated(): void {
    (this.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aColor') as BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aSize') as BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aAlpha') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
