import * as THREE from 'three';
import type { MapAmbientMotesSpec } from '@average.dev/palisade-shared';

const MOTES_VERTEX = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform float uMinY;
  uniform float uMaxY;
  uniform float uRiseSpeed;
  varying float vAlpha;

  void main() {
    float span = max(0.5, uMaxY - uMinY);
    float rawY = position.y + uTime * uRiseSpeed * (0.65 + aSeed.x * 0.7);
    float yNorm = fract((rawY - uMinY) / span);
    float y = uMinY + yNorm * span;

    float swayX = sin(uTime * (0.45 + aSeed.y * 0.5) + aSeed.z * 6.28318) * 0.65;
    float swayZ = cos(uTime * (0.38 + aSeed.x * 0.45) + aSeed.y * 6.28318) * 0.65;
    vec4 mvPos = modelViewMatrix * vec4(position.x + swayX, y, position.z + swayZ, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float size = (18.0 + aSeed.x * 24.0) / max(4.0, -mvPos.z);
    gl_PointSize = clamp(size, 1.5, 6.0);

    float fadeEnds = smoothstep(0.0, 0.18, yNorm) * (1.0 - smoothstep(0.78, 1.0, yNorm));
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.6 + aSeed.z * 1.4) + aSeed.x * 9.0);
    vAlpha = fadeEnds * twinkle;
  }
`;

const MOTES_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - 0.5;
    float d = length(centered) * 2.0;
    if (d > 1.0) discard;
    float glow = pow(1.0 - d, 2.2);
    gl_FragColor = vec4(uColor * 1.35, glow * vAlpha * 0.68);
  }
`;

/**
 * Reusable single-draw-call GPU ambient sky/meadow dust motes system configured
 * declaratively by `MapAmbientMotesSpec` (`map.environment.atmosphere.ambientMotes`).
 */
export class AmbientMotesSystem {
  readonly points: THREE.Points;
  readonly count: number;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly uTime: { value: number };

  constructor(spec: MapAmbientMotesSpec) {
    this.count = Math.max(0, Math.floor(spec.count));
    const positions = new Float32Array(this.count * 3);
    const seeds = new Float32Array(this.count * 3);
    const minY = spec.minY;
    const maxY = Math.max(minY + 0.5, spec.maxY);

    let rngState = (1973 + this.count * 31) >>> 0;
    const rand = () => {
      rngState = (rngState * 1664525 + 1013904223) >>> 0;
      return rngState / 0xffffffff;
    };

    for (let i = 0; i < this.count; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * Math.max(1, spec.radius);
      positions[i * 3 + 0] = Math.cos(angle) * dist;
      positions[i * 3 + 1] = minY + rand() * (maxY - minY);
      positions[i * 3 + 2] = Math.sin(angle) * dist;

      seeds[i * 3 + 0] = rand();
      seeds[i * 3 + 1] = rand();
      seeds[i * 3 + 2] = rand();
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    this.uTime = { value: 0 };
    this.material = new THREE.ShaderMaterial({
      vertexShader: MOTES_VERTEX,
      fragmentShader: MOTES_FRAGMENT,
      uniforms: {
        uTime: this.uTime,
        uMinY: { value: minY },
        uMaxY: { value: maxY },
        uRiseSpeed: { value: Math.max(0.05, spec.riseSpeed) },
        uColor: { value: new THREE.Color(spec.color) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'AmbientMotesSystem';
    this.points.frustumCulled = false;
  }

  update(dtSeconds: number): void {
    if (dtSeconds <= 0 || !Number.isFinite(dtSeconds)) {
      return;
    }
    this.uTime.value += dtSeconds;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
