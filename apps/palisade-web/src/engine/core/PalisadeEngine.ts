import * as THREE from 'three';
import type {
  PlayerInputPayload,
  StructureSnapshot,
} from '@average.dev/palisade-shared';
import type {
  CameraModeId,
  CameraMovementContext,
  CameraTarget,
} from '../camera/CameraMode';
import { CameraRig } from '../camera/CameraRig';
import type { MovementKeyState } from '../input/KeyboardMovementInput';
import { LocalPlayerPredictor } from '../prediction/LocalPlayerPredictor';
import type {
  EngineAction,
  EngineEvent,
  EngineUiSnapshot,
  LocalSimulationMode,
} from './EngineActions';
import type {
  BuildPreviewState,
  RenderPlayerBox,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from './SceneLayer';

export type { LocalSimulationMode } from './EngineActions';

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

function isLayerSubscribedToAnyState(
  layer: SceneLayer,
  changed: ReadonlySet<WorldStateKey>
): boolean {
  if (!layer.subscribedStates) {
    return true;
  }
  for (const key of layer.subscribedStates) {
    if (changed.has(key)) {
      return true;
    }
  }
  return false;
}

/**
 * Pure Three.js engine decoupled from React and Colyseus.
 * Manages the WebGL renderer, camera rig, local prediction/simulation, RAF loop,
 * typed EngineAction dispatch, and subscription-based SceneLayer modules.
 */
export class PalisadeEngine {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly cameraRig: CameraRig;
  private readonly localPredictor = new LocalPlayerPredictor();
  private readonly layers: SceneLayer[] = [];
  private readonly tickLayers: SceneLayer[] = [];
  private readonly uiListeners = new Set<() => void>();
  private readonly externalPointerLockChange: ((locked: boolean) => void) | undefined;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private localSimulationMode: LocalSimulationMode;
  private movementInputProvider: (() => MovementKeyState | null) | null;
  private worldState: WorldRenderState;
  private uiSnapshot: EngineUiSnapshot;
  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private disposed = false;

  constructor(options: PalisadeEngineOptions) {
    this.container = options.container;
    this.worldState = { ...options.initialState, players: options.initialState?.players ?? [] };
    this.localSimulationMode = options.localSimulationMode ?? 'none';
    this.movementInputProvider = options.movementInputProvider ?? null;
    this.externalPointerLockChange = options.onPointerLockChange;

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
      onPointerLockChange: (locked) => this.handlePointerLockChange(locked),
    });

    this.uiSnapshot = {
      cameraMode: this.cameraRig.getModeId(),
      isPointerLocked: this.cameraRig.isPointerLocked(),
      cameraCapabilities: this.cameraRig.getCapabilities(),
    };

    for (const layer of options.layers ?? []) {
      this.addLayer(layer);
    }

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.handleResize())
        : null;
    this.resizeObserver?.observe(this.container);
  }

  dispatch(action: EngineAction): void {
    if (this.disposed) {
      return;
    }

    switch (action.type) {
      case 'world/playersSynced':
        this.worldState = { ...this.worldState, players: action.players };
        this.syncLocalPredictorFromWorldState(this.worldState);
        this.notifyStateChange(new Set<WorldStateKey>(['players']));
        break;

      case 'world/structuresSynced':
        this.worldState = { ...this.worldState, structures: action.structures };
        this.notifyStateChange(new Set<WorldStateKey>(['structures']));
        break;

      case 'build/previewUpdated':
        this.worldState = { ...this.worldState, buildPreview: action.preview };
        this.notifyStateChange(new Set<WorldStateKey>(['buildPreview']));
        break;

      case 'build/structureSelected':
        if (this.worldState.selectedStructureId === action.structureId) {
          return;
        }
        this.worldState = {
          ...this.worldState,
          selectedStructureId: action.structureId,
        };
        this.notifyStateChange(new Set<WorldStateKey>(['selectedStructureId']));
        break;

      case 'build/structureHovered':
        if (this.worldState.hoveredStructureId === action.structureId) {
          return;
        }
        this.worldState = {
          ...this.worldState,
          hoveredStructureId: action.structureId,
        };
        this.notifyStateChange(new Set<WorldStateKey>(['hoveredStructureId']));
        break;

      case 'build/inputModeChanged':
        this.cameraRig.setInputSuspended(action.active);
        break;

      case 'camera/modeSet':
        this.applyCameraMode(action.mode);
        break;

      case 'camera/reset':
        this.cameraRig.reset(this.getLocalCameraTarget());
        break;

      case 'simulation/modeSet':
        this.applyLocalSimulationMode(action.mode);
        break;

      case 'event/emitted':
        this.emitEvent(action.event);
        break;
    }
  }

  subscribeUi(listener: () => void): () => void {
    this.uiListeners.add(listener);
    return () => {
      this.uiListeners.delete(listener);
    };
  }

  getUiSnapshot(): EngineUiSnapshot {
    return this.uiSnapshot;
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
    if (layer.onTick) {
      this.tickLayers.push(layer);
    }
    const initialKeys = this.getPopulatedStateKeys();
    if (layer.onStateChange && isLayerSubscribedToAnyState(layer, initialKeys)) {
      layer.onStateChange(initialKeys, this.getRenderWorldState());
    }
  }

  removeLayer(layerId: string): boolean {
    const index = this.layers.findIndex((layer) => layer.id === layerId);
    if (index === -1) {
      return false;
    }
    const [removed] = this.layers.splice(index, 1);
    const tickIndex = this.tickLayers.indexOf(removed);
    if (tickIndex !== -1) {
      this.tickLayers.splice(tickIndex, 1);
    }
    removed.dispose();
    return true;
  }

  getLayerIds(): string[] {
    return this.layers.map((layer) => layer.id);
  }

  getCameraMode(): CameraModeId {
    return this.cameraRig.getModeId();
  }

  getCameraYaw(): number {
    return this.cameraRig.getCameraYaw();
  }

  getCameraMovementContext(): CameraMovementContext {
    return this.cameraRig.getMovementContext();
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

  /**
   * Intersects a viewport client coordinate with the Y = 0 ground plane.
   */
  screenToGroundPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    if (!this.setRaycasterFromClientPoint(clientX, clientY)) {
      return null;
    }
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return null;
    }
    return { x: hit.x, z: hit.z };
  }

  /**
   * Intersects a viewport client coordinate with registered layers implementing pickStructure().
   */
  screenToStructureId(clientX: number, clientY: number): string | null {
    if (!this.setRaycasterFromClientPoint(clientX, clientY)) {
      return null;
    }
    for (let i = this.layers.length - 1; i >= 0; i -= 1) {
      const picked = this.layers[i].pickStructure?.(this.raycaster);
      if (picked) {
        return picked;
      }
    }
    return null;
  }

  setMovementInputProvider(provider: (() => MovementKeyState | null) | null): void {
    this.movementInputProvider = provider;
  }

  recordSentInput(input: PlayerInputPayload, dtSeconds?: number, nowMs?: number): void {
    if (this.localSimulationMode !== 'networked') {
      return;
    }
    this.localPredictor.recordSentInput(input, dtSeconds, nowMs);
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use dispatch({ type: 'camera/modeSet', mode }). */
  setCameraMode(mode: CameraModeId): void {
    this.dispatch({ type: 'camera/modeSet', mode });
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use getCameraMovementContext().facingYawOverride. */
  getAimRotationY(): number | undefined {
    return this.cameraRig.getAimRotationY();
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use dispatch({ type: 'build/inputModeChanged', active }). */
  exitPointerLock(): void {
    if (!this.disposed) {
      this.cameraRig.exitPointerLock();
    }
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use dispatch({ type: 'world/structuresSynced', structures }). */
  setStructures(structures: StructureSnapshot[]): void {
    this.dispatch({ type: 'world/structuresSynced', structures });
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use dispatch({ type: 'build/previewUpdated', preview }). */
  setBuildPreview(buildPreview: BuildPreviewState | null): void {
    this.dispatch({ type: 'build/previewUpdated', preview: buildPreview });
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use dispatch({ type: 'simulation/modeSet', mode }). */
  setLocalSimulationMode(mode: LocalSimulationMode): void {
    this.dispatch({ type: 'simulation/modeSet', mode });
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use dispatch({ type: 'world/playersSynced', players }). */
  setWorldState(nextState: WorldRenderState): void {
    if (this.disposed) {
      return;
    }

    const changed = new Set<WorldStateKey>(['players']);
    const merged: WorldRenderState = {
      ...this.worldState,
      players: nextState.players,
    };

    if (nextState.structures !== undefined) {
      merged.structures = nextState.structures;
      changed.add('structures');
    }
    if (nextState.buildPreview !== undefined) {
      merged.buildPreview = nextState.buildPreview;
      changed.add('buildPreview');
    }
    if (nextState.selectedStructureId !== undefined) {
      merged.selectedStructureId = nextState.selectedStructureId;
      changed.add('selectedStructureId');
    }
    if (nextState.hoveredStructureId !== undefined) {
      merged.hoveredStructureId = nextState.hoveredStructureId;
      changed.add('hoveredStructureId');
    }

    this.worldState = merged;
    this.syncLocalPredictorFromWorldState(merged);
    this.notifyStateChange(changed);
  }

  /** @deprecated Transitional wrapper removed in Phase 3; use dispatch({ type: 'camera/reset' }). */
  resetCamera(): void {
    this.dispatch({ type: 'camera/reset' });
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
      // [CAMERA_VIEW: third-person]
      const { facingYawOverride } = this.cameraRig.getMovementContext();
      if (facingYawOverride !== undefined) {
        this.localPredictor.setFacingYawOverride(facingYawOverride);
        renderState = this.getRenderWorldState();
      }
    }

    for (const layer of this.tickLayers) {
      layer.onTick?.(dtSeconds, renderState);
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
    this.uiListeners.clear();

    for (let i = this.layers.length - 1; i >= 0; i -= 1) {
      this.layers[i].dispose();
    }
    this.layers.length = 0;
    this.tickLayers.length = 0;

    this.renderer.dispose();
    const canvas = this.renderer.domElement;
    if (canvas && canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }

  private getContext(): SceneContext {
    return {
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
    };
  }

  private setRaycasterFromClientPoint(clientX: number, clientY: number): boolean {
    if (this.disposed) {
      return false;
    }
    const canvas = this.renderer.domElement;
    if (!canvas) {
      return false;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }

    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);
    return true;
  }

  private getPopulatedStateKeys(): Set<WorldStateKey> {
    const keys = new Set<WorldStateKey>(['players']);
    if (this.worldState.structures !== undefined) {
      keys.add('structures');
    }
    if (this.worldState.buildPreview !== undefined) {
      keys.add('buildPreview');
    }
    if (this.worldState.selectedStructureId !== undefined) {
      keys.add('selectedStructureId');
    }
    if (this.worldState.hoveredStructureId !== undefined) {
      keys.add('hoveredStructureId');
    }
    return keys;
  }

  private applyCameraMode(mode: CameraModeId): void {
    if (this.cameraRig.getModeId() === mode) {
      return;
    }
    this.cameraRig.setMode(mode, this.getLocalCameraTarget());
    this.syncUiSnapshot();
    this.emitEvent({ type: 'evt:camera:modeChanged', mode });
  }

  private applyLocalSimulationMode(mode: LocalSimulationMode): void {
    this.localSimulationMode = mode;
    if (mode === 'none') {
      this.localPredictor.reset();
    } else {
      this.syncLocalPredictorFromWorldState(this.worldState);
    }
  }

  private handlePointerLockChange(locked: boolean): void {
    this.syncUiSnapshot(locked);
    this.externalPointerLockChange?.(locked);
  }

  private syncUiSnapshot(pointerLockedOverride?: boolean): void {
    const nextMode = this.cameraRig.getModeId();
    const nextLocked = pointerLockedOverride ?? this.cameraRig.isPointerLocked();
    if (
      this.uiSnapshot.cameraMode === nextMode &&
      this.uiSnapshot.isPointerLocked === nextLocked
    ) {
      return;
    }

    this.uiSnapshot = {
      cameraMode: nextMode,
      isPointerLocked: nextLocked,
      cameraCapabilities: this.cameraRig.getCapabilities(),
    };
    for (const listener of this.uiListeners) {
      listener();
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
    const movementContext = this.cameraRig.getMovementContext();
    this.localPredictor.stepFrame(
      {
        forward: keys.forward,
        backward: keys.backward,
        left: keys.left,
        right: keys.right,
        cameraYaw: movementContext.cameraYaw,
        // [CAMERA_VIEW: third-person]
        aimRotationY: movementContext.facingYawOverride,
      },
      dtSeconds
    );
  }

  private notifyStateChange(changed: ReadonlySet<WorldStateKey>): void {
    const renderState = this.getRenderWorldState();
    for (const layer of this.layers) {
      if (layer.onStateChange && isLayerSubscribedToAnyState(layer, changed)) {
        layer.onStateChange(changed, renderState);
      }
    }
  }

  private emitEvent(event: EngineEvent): void {
    const renderState = this.getRenderWorldState();
    for (const layer of this.layers) {
      if (!layer.onEvent) {
        continue;
      }
      if (!layer.subscribedEvents || layer.subscribedEvents.includes(event.type)) {
        layer.onEvent(event, renderState);
      }
    }
  }

  private getRenderWorldState(): WorldRenderState {
    const predicted =
      this.localSimulationMode !== 'none' ? this.localPredictor.getState() : null;
    if (!predicted) {
      return this.worldState;
    }

    const players = this.worldState.players.map((player) =>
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
    );

    return {
      ...this.worldState,
      players,
    };
  }

  private getLocalCameraTarget(
    state: WorldRenderState = this.getRenderWorldState()
  ): CameraTarget | null {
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
