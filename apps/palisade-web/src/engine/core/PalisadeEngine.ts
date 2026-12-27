import * as THREE from 'three';
import type {
  PlayerInputPayload,
  StructureSnapshot,
} from '@average.dev/palisade-shared';
import type { CameraModeId, CameraTarget } from '../camera/CameraMode';
import { CameraRig } from '../camera/CameraRig';
import type { MovementKeyState } from '../input/KeyboardMovementInput';
import { LocalPlayerPredictor } from '../prediction/LocalPlayerPredictor';
import type {
  BuildPreviewState,
  RenderPlayerBox,
  SceneContext,
  SceneLayer,
  WorldRenderState,
} from './SceneLayer';

export type LocalSimulationMode = 'none' | 'local' | 'networked';

export interface PalisadeEngineOptions {
  container: HTMLElement;
  layers?: SceneLayer[];
  initialState?: WorldRenderState;
  rendererFactory?: (container: HTMLElement) => THREE.WebGLRenderer;
  enableControls?: boolean;
  cameraMode?: CameraModeId;
  localSimulationMode?: LocalSimulationMode;
  movementInputProvider?: () => MovementKeyState | null;
  onPointerLockChange?: (locked: boolean) => void;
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

function findLocalPlayer(state: WorldRenderState): RenderPlayerBox | undefined {
  return state.players.find((player) => player.isLocal);
}

/**
 * Pure Three.js engine decoupled from React and Colyseus.
 * Manages the WebGL renderer, camera rig, local prediction/simulation, RAF loop,
 * and an ordered stack of composable SceneLayer modules.
 */
export class PalisadeEngine {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly cameraRig: CameraRig;
  private readonly localPredictor = new LocalPlayerPredictor();
  private readonly layers: SceneLayer[] = [];
  private readonly resizeObserver: ResizeObserver | null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private localSimulationMode: LocalSimulationMode;
  private movementInputProvider: (() => MovementKeyState | null) | null;
  private worldState: WorldRenderState;
  private structuresOverride: StructureSnapshot[] | undefined;
  private buildPreviewOverride: BuildPreviewState | null | undefined;
  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private disposed = false;

  constructor(options: PalisadeEngineOptions) {
    this.container = options.container;
    this.worldState = options.initialState ?? { players: [] };
    this.localSimulationMode = options.localSimulationMode ?? 'none';
    this.movementInputProvider = options.movementInputProvider ?? null;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 200);
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    this.camera.lookAt(DEFAULT_CAMERA_TARGET);

    const factory = options.rendererFactory ?? createDefaultRenderer;
    this.renderer = factory(this.container);
    this.renderer.setSize(width, height, false);

    this.syncLocalPredictorFromWorldState(this.worldState);

    this.cameraRig = new CameraRig({
      context: {
        camera: this.camera,
        domElement: this.renderer.domElement ?? null,
      },
      initialMode: options.cameraMode ?? 'three-quarter',
      initialTarget: this.getLocalCameraTarget(),
      enableControls: options.enableControls !== false,
      onPointerLockChange: options.onPointerLockChange,
    });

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
    layer.update?.(0, this.getRenderWorldState());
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

  setCameraMode(mode: CameraModeId): void {
    if (this.disposed) {
      return;
    }
    this.cameraRig.setMode(mode, this.getLocalCameraTarget());
  }

  getCameraMode(): CameraModeId {
    return this.cameraRig.getModeId();
  }

  getCameraYaw(): number {
    return this.cameraRig.getCameraYaw();
  }

  getAimRotationY(): number | undefined {
    return this.cameraRig.getAimRotationY();
  }

  isPointerLocked(): boolean {
    return this.cameraRig.isPointerLocked();
  }

  getCanvasElement(): HTMLCanvasElement | null {
    return this.renderer.domElement ?? null;
  }

  getContainerElement(): HTMLElement {
    return this.container;
  }

  exitPointerLock(): void {
    if (!this.disposed) {
      this.cameraRig.exitPointerLock();
    }
  }

  /**
   * Intersects a viewport client coordinate with the Y = 0 ground plane.
   */
  screenToGroundPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    if (this.disposed) {
      return null;
    }
    const canvas = this.renderer.domElement;
    if (!canvas) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }

    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);

    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return null;
    }
    return { x: hit.x, z: hit.z };
  }

  setStructures(structures: StructureSnapshot[]): void {
    this.structuresOverride = structures;
    if (this.disposed) {
      return;
    }
    this.notifyLayers();
  }

  setBuildPreview(buildPreview: BuildPreviewState | null): void {
    this.buildPreviewOverride = buildPreview;
    if (this.disposed) {
      return;
    }
    this.notifyLayers();
  }

  setMovementInputProvider(provider: (() => MovementKeyState | null) | null): void {
    this.movementInputProvider = provider;
  }

  setLocalSimulationMode(mode: LocalSimulationMode): void {
    this.localSimulationMode = mode;
    if (mode === 'none') {
      this.localPredictor.reset();
    } else {
      this.syncLocalPredictorFromWorldState(this.worldState);
    }
  }

  recordSentInput(input: PlayerInputPayload, dtSeconds: number): void {
    if (this.localSimulationMode !== 'networked') {
      return;
    }
    this.localPredictor.recordSentInput(input, dtSeconds);
  }

  setWorldState(nextState: WorldRenderState): void {
    this.worldState = nextState;
    if (nextState.structures !== undefined) {
      this.structuresOverride = nextState.structures;
    }
    if (nextState.buildPreview !== undefined) {
      this.buildPreviewOverride = nextState.buildPreview;
    }
    if (this.disposed) {
      return;
    }
    this.syncLocalPredictorFromWorldState(nextState);
    this.notifyLayers();
  }

  resetCamera(): void {
    this.cameraRig.reset(this.getLocalCameraTarget());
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

    this.stepLocalPrediction(dtSeconds);
    let renderState = this.getRenderWorldState();
    this.cameraRig.update(dtSeconds, this.getLocalCameraTarget(renderState));

    if (this.localSimulationMode !== 'none') {
      const aimRotationY = this.cameraRig.getAimRotationY();
      if (aimRotationY !== undefined) {
        this.localPredictor.setAimRotationY(aimRotationY);
        renderState = this.getRenderWorldState();
      }
    }

    for (const layer of this.layers) {
      layer.update?.(dtSeconds, renderState);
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
    this.cameraRig.dispose();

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

  private syncLocalPredictorFromWorldState(state: WorldRenderState): void {
    if (this.localSimulationMode === 'none') {
      return;
    }
    const localPlayer = findLocalPlayer(state);
    if (!localPlayer) {
      this.localPredictor.reset();
      return;
    }
    if (this.localSimulationMode === 'networked') {
      this.localPredictor.reconcile(localPlayer);
    } else {
      this.localPredictor.syncFromSpawn(localPlayer);
    }
  }

  private stepLocalPrediction(dtSeconds: number): void {
    if (this.localSimulationMode === 'none' || dtSeconds <= 0) {
      return;
    }
    const keys = this.movementInputProvider?.();
    if (!keys) {
      return;
    }
    this.localPredictor.stepFrame(
      {
        forward: keys.forward,
        backward: keys.backward,
        left: keys.left,
        right: keys.right,
        cameraYaw: this.cameraRig.getCameraYaw(),
        aimRotationY: this.cameraRig.getAimRotationY(),
      },
      dtSeconds
    );
  }

  private notifyLayers(): void {
    const renderState = this.getRenderWorldState();
    for (const layer of this.layers) {
      layer.update?.(0, renderState);
    }
  }

  private getRenderWorldState(): WorldRenderState {
    const predicted =
      this.localSimulationMode !== 'none' ? this.localPredictor.getState() : null;
    const hasOverrides =
      this.structuresOverride !== undefined || this.buildPreviewOverride !== undefined;

    if (!predicted && !hasOverrides) {
      return this.worldState;
    }

    const players = predicted
      ? this.worldState.players.map((player) =>
          player.sessionId === predicted.sessionId
            ? {
                ...player,
                x: predicted.x,
                y: predicted.y,
                z: predicted.z,
                rotationY: predicted.rotationY,
                vx: predicted.vx,
                vz: predicted.vz,
                action: predicted.action,
              }
            : player
        )
      : this.worldState.players;

    const merged: WorldRenderState = {
      ...this.worldState,
      players,
    };
    if (this.structuresOverride !== undefined) {
      merged.structures = this.structuresOverride;
    }
    if (this.buildPreviewOverride !== undefined) {
      merged.buildPreview = this.buildPreviewOverride;
    }
    return merged;
  }

  private getLocalCameraTarget(state: WorldRenderState = this.getRenderWorldState()): CameraTarget | null {
    const local = findLocalPlayer(state);
    if (!local) {
      return null;
    }
    return {
      x: local.x,
      y: local.y,
      z: local.z,
      rotationY: local.rotationY ?? 0,
    };
  }
}
