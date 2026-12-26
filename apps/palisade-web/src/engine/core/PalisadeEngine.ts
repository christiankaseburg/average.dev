import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SceneContext, SceneLayer, WorldRenderState } from './SceneLayer';

export interface PalisadeEngineOptions {
  container: HTMLElement;
  layers?: SceneLayer[];
  initialState?: WorldRenderState;
  rendererFactory?: (container: HTMLElement) => THREE.WebGLRenderer;
  enableControls?: boolean;
}

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(16, 15, 18);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0.5, 0);

function createDefaultRenderer(container: HTMLElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);
  return renderer;
}

/**
 * Pure Three.js engine decoupled from React and Colyseus.
 * Manages the WebGL renderer, camera, touch-friendly OrbitControls, RAF loop,
 * and an ordered stack of composable SceneLayer modules.
 */
export class PalisadeEngine {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls | null;
  private readonly layers: SceneLayer[] = [];
  private readonly resizeObserver: ResizeObserver | null;

  private worldState: WorldRenderState;
  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private disposed = false;

  constructor(options: PalisadeEngineOptions) {
    this.container = options.container;
    this.worldState = options.initialState ?? { players: [] };

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 200);
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    this.camera.lookAt(DEFAULT_CAMERA_TARGET);

    const factory = options.rendererFactory ?? createDefaultRenderer;
    this.renderer = factory(this.container);
    this.renderer.setSize(width, height, false);

    if (options.enableControls !== false && this.renderer.domElement) {
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
      this.controls.minDistance = 4;
      this.controls.maxDistance = 58;
      this.controls.target.copy(DEFAULT_CAMERA_TARGET);
      this.controls.update();
    } else {
      this.controls = null;
    }

    for (const layer of options.layers ?? []) {
      this.addLayer(layer);
    }

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.handleResize())
        : null;
    this.resizeObserver?.observe(this.container);
  }

  private getContext(): SceneContext {
    return {
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
    };
  }

  addLayer(layer: SceneLayer): void {
    if (this.disposed) {
      return;
    }
    if (this.layers.some((existing) => existing.id === layer.id)) {
      throw new Error(`SceneLayer with id "${layer.id}" is already registered`);
    }
    layer.init(this.getContext());
    this.layers.push(layer);
    layer.update?.(0, this.worldState);
  }

  removeLayer(layerId: string): boolean {
    const index = this.layers.findIndex((layer) => layer.id === layerId);
    if (index === -1) {
      return false;
    }
    const [removed] = this.layers.splice(index, 1);
    removed.dispose();
    return true;
  }

  getLayerIds(): string[] {
    return this.layers.map((layer) => layer.id);
  }

  setWorldState(nextState: WorldRenderState): void {
    this.worldState = nextState;
    if (this.disposed) {
      return;
    }
    for (const layer of this.layers) {
      layer.update?.(0, this.worldState);
    }
  }

  resetCamera(): void {
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    if (this.controls) {
      this.controls.target.copy(DEFAULT_CAMERA_TARGET);
      this.controls.update();
    } else {
      this.camera.lookAt(DEFAULT_CAMERA_TARGET);
    }
  }

  handleResize(): void {
    if (this.disposed) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  renderFrame(dtSeconds: number): void {
    if (this.disposed) {
      return;
    }
    this.controls?.update();
    for (const layer of this.layers) {
      layer.update?.(dtSeconds, this.worldState);
    }
    this.renderer.render(this.scene, this.camera);
  }

  start(): void {
    if (this.disposed || this.rafId !== null) {
      return;
    }
    this.lastTimestampMs = performance.now();
    const tick = (timestampMs: number): void => {
      if (this.disposed) {
        return;
      }
      const rawDt = (timestampMs - this.lastTimestampMs) / 1000;
      const dtSeconds = Math.min(Math.max(rawDt, 0), 0.1);
      this.lastTimestampMs = timestampMs;

      this.renderFrame(dtSeconds);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.stop();
    this.resizeObserver?.disconnect();
    this.controls?.dispose();

    for (let i = this.layers.length - 1; i >= 0; i -= 1) {
      this.layers[i].dispose();
    }
    this.layers.length = 0;

    this.renderer.dispose();
    const canvas = this.renderer.domElement;
    if (canvas && canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
