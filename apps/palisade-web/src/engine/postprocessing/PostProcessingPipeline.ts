import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export interface PostProcessingConfig {
  enabled: boolean;
  bloomStrength?: number;
  bloomThreshold?: number;
  bloomRadius?: number;
}

const DEFAULT_BLOOM_STRENGTH = 0.36;
const DEFAULT_BLOOM_THRESHOLD = 0.88;
const DEFAULT_BLOOM_RADIUS = 0.45;

/**
 * Tier-aware pure-Three.js post-processing pipeline (`EffectComposer` → `RenderPass`
 * → half-res `UnrealBloomPass` → `OutputPass`). Automatically falls back to direct
 * `renderer.render()` when disabled or when running against headless/mock renderers.
 */
export class PostProcessingPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private enabled = false;
  private readonly supported: boolean;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private bloomStrength = DEFAULT_BLOOM_STRENGTH;
  private bloomThreshold = DEFAULT_BLOOM_THRESHOLD;
  private bloomRadius = DEFAULT_BLOOM_RADIUS;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.supported =
      typeof renderer.getContext === 'function' && Boolean(renderer.getContext());
  }

  isSupported(): boolean {
    return this.supported;
  }

  isEnabled(): boolean {
    return this.enabled && this.supported;
  }

  configure(config: PostProcessingConfig): void {
    this.enabled = Boolean(config.enabled);
    if (typeof config.bloomStrength === 'number' && Number.isFinite(config.bloomStrength)) {
      this.bloomStrength = Math.max(0, Math.min(2, config.bloomStrength));
    }
    if (
      typeof config.bloomThreshold === 'number' &&
      Number.isFinite(config.bloomThreshold)
    ) {
      this.bloomThreshold = Math.max(0, Math.min(4, config.bloomThreshold));
    }
    if (typeof config.bloomRadius === 'number' && Number.isFinite(config.bloomRadius)) {
      this.bloomRadius = Math.max(0, Math.min(1.5, config.bloomRadius));
    }

    if (this.enabled && this.supported) {
      this.ensureComposer();
      if (this.bloomPass) {
        this.bloomPass.strength = this.bloomStrength;
        this.bloomPass.threshold = this.bloomThreshold;
        this.bloomPass.radius = this.bloomRadius;
      }
    }
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = Math.max(0.5, pixelRatio || 1);
    if (this.composer) {
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.round(this.width * 0.5)),
        Math.max(1, Math.round(this.height * 0.5))
      );
    }
  }

  render(): void {
    if (this.enabled && this.supported && this.composer) {
      const info = this.renderer.info;
      if (info && typeof info.reset === 'function') {
        // Keep autoReset off across EffectComposer passes so the final OutputPass
        // fullscreen triangle does not overwrite total scene draw calls and triangles.
        const prevAutoReset = info.autoReset;
        info.autoReset = false;
        info.reset();
        try {
          this.composer.render();
        } finally {
          info.autoReset = prevAutoReset;
        }
      } else {
        this.composer.render();
      }
      return;
    }
    this.renderer.render(this.scene, this.camera);
  }

  getBloomState(): {
    enabled: boolean;
    strength: number;
    threshold: number;
    radius: number;
  } {
    return {
      enabled: this.isEnabled(),
      strength: this.bloomStrength,
      threshold: this.bloomThreshold,
      radius: this.bloomRadius,
    };
  }

  dispose(): void {
    this.bloomPass?.dispose?.();
    this.composer?.dispose?.();
    this.bloomPass = null;
    this.composer = null;
  }

  private ensureComposer(): void {
    if (this.composer || !this.supported) {
      return;
    }
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.pixelRatio);
    composer.setSize(this.width, this.height);

    const renderPass = new RenderPass(this.scene, this.camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.round(this.width * 0.5)),
        Math.max(1, Math.round(this.height * 0.5))
      ),
      this.bloomStrength,
      this.bloomRadius,
      this.bloomThreshold
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
  }
}
