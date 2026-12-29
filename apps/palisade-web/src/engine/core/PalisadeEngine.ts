import * as THREE from 'three';
import {
  NPC_COLLISION_RADIUS,
  PLAYER_COLLISION_RADIUS,
  PLAYGROUND_DEFAULT_MAP_ID,
  buildMapColliders,
  buildSpatialBoxGrid,
  buildStructureColliders,
  computeMapPlayerSpawnPosition,
  createInitialResourceSnapshots,
  getMapDefinition,
  getNpcArchetype,
  getPlaygroundDefaultMapDefinition,
  getStructureDefinition,
  normalizeYaw,
  type CharacterSocketName,
  type CircleCollider2D,
  type MapCollisionData,
  type MapDefinition,
  type PlayerInputPayload,
  type SpatialBoxGrid,
  type Vec3,
  type WeaponStyle,
  type WorldBox,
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
  EngineDebugStats,
  EngineEvent,
  EngineUiSnapshot,
  LocalSimulationMode,
  MinimapSnapshot,
} from './EngineActions';
import type {
  RenderPlayerCharacter,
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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

function findLocalPlayer(state: WorldRenderState): RenderPlayerCharacter | undefined {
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
  private readonly aimReticle: THREE.Group;
  private readonly aimReticleGeometries: THREE.BufferGeometry[] = [];
  private readonly aimReticleMaterials: THREE.Material[] = [];
  private readonly handlePointerMoveAim: (event: PointerEvent) => void;
  private readonly handlePointerLeaveAim: () => void;
  private lastPointerClientPos: { x: number; y: number } | null = null;
  private lastAimPoint: Vec3 | null = null;
  private buildInputActive = false;
  private uiInputSuspended = false;
  private structureColliders: readonly WorldBox[] = [];
  private solidBoxGrid: SpatialBoxGrid | null = null;
  private activeMap: MapDefinition;
  private mapCollision: MapCollisionData;
  private smoothedFrameMs = 16.6;
  private maxFrameMs = 16.6;
  private lastMaxResetMs = 0;

  private localSimulationMode: LocalSimulationMode;
  private movementInputProvider: (() => MovementKeyState | null) | null;
  private worldState: WorldRenderState;
  private uiSnapshot: EngineUiSnapshot;
  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private lastRenderedAtMs = 0;
  private maxFps: number | null = 60;
  private disposed = false;

  constructor(options: PalisadeEngineOptions) {
    this.container = options.container;
    this.worldState = {
      ...options.initialState,
      mapId: options.initialState?.mapId ?? PLAYGROUND_DEFAULT_MAP_ID,
      players: options.initialState?.players ?? [],
    };
    this.activeMap =
      getMapDefinition(this.worldState.mapId) ?? getPlaygroundDefaultMapDefinition();
    this.mapCollision = buildMapColliders(this.activeMap, this.worldState.resources);
    this.localSimulationMode = options.localSimulationMode ?? 'none';
    this.movementInputProvider = options.movementInputProvider ?? null;
    this.externalPointerLockChange = options.onPointerLockChange;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 360);
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    this.camera.lookAt(DEFAULT_CAMERA_TARGET);

    const factory = options.rendererFactory ?? createDefaultRenderer;
    this.renderer = factory(this.container);
    this.renderer.setSize(width, height, false);

    this.syncLocalPredictorFromWorldState(this.worldState);
    this.syncPredictorMapColliders();
    this.syncPredictorStructureColliders();
    this.syncPredictorActorColliders();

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

    // Lightweight ground aim reticle for 3/4 cursor aiming (zero React state churn)
    this.aimReticle = new THREE.Group();
    this.aimReticle.name = 'AimGroundReticle';
    this.aimReticle.visible = false;
    const outerRingGeo = new THREE.RingGeometry(0.28, 0.35, 24);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    const dotGeo = new THREE.CircleGeometry(0.06, 12);
    const dotMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.rotation.x = -Math.PI / 2;
    dot.position.y = 0.002;
    this.aimReticle.add(outerRing, dot);
    this.aimReticleGeometries.push(outerRingGeo, dotGeo);
    this.aimReticleMaterials.push(outerRingMat, dotMat);
    this.scene.add(this.aimReticle);

    this.handlePointerMoveAim = (event: PointerEvent): void => {
      this.lastPointerClientPos = { x: event.clientX, y: event.clientY };
      this.updateGroundAimReticle();
    };
    this.handlePointerLeaveAim = (): void => {
      this.aimReticle.visible = false;
    };
    const canvasEl = this.renderer.domElement;
    canvasEl?.addEventListener?.('pointermove', this.handlePointerMoveAim);
    canvasEl?.addEventListener?.('pointerdown', this.handlePointerMoveAim);
    canvasEl?.addEventListener?.('pointerleave', this.handlePointerLeaveAim);
  }

  dispatch(action: EngineAction): void {
    if (this.disposed) {
      return;
    }

    switch (action.type) {
      case 'world/playersSynced': {
        this.worldState = { ...this.worldState, players: action.players };
        const local = findLocalPlayer(this.worldState);
        if (local) {
          this.localPredictor.setLocalAlive(
            local.alive !== false && local.action !== 'downed'
          );
        }
        this.syncLocalPredictorFromWorldState(this.worldState);
        this.syncPredictorActorColliders();
        this.notifyStateChange(new Set<WorldStateKey>(['players']));
        break;
      }

      case 'world/mapSynced': {
        const nextMap =
          getMapDefinition(action.mapId) ?? getPlaygroundDefaultMapDefinition();
        const mapChanged = nextMap.id !== this.activeMap.id;
        this.activeMap = nextMap;
        this.worldState = {
          ...this.worldState,
          mapId: nextMap.id,
          ...(action.resources !== undefined ? { resources: action.resources } : {}),
        };
        this.rebuildMapCollision();
        if (mapChanged && this.localSimulationMode === 'local') {
          const spawn = computeMapPlayerSpawnPosition(nextMap, 0);
          this.localPredictor.reposition(spawn.x, spawn.y, spawn.z);
          this.cameraRig.reset(this.getLocalCameraTarget());
        }
        const changed = new Set<WorldStateKey>(['mapId']);
        if (action.resources !== undefined) {
          changed.add('resources');
        }
        this.notifyStateChange(changed);
        break;
      }

      case 'world/resourcesSynced':
        this.worldState = { ...this.worldState, resources: action.resources };
        this.rebuildMapCollision();
        this.notifyStateChange(new Set<WorldStateKey>(['resources']));
        break;

      case 'debug/optionsUpdated': {
        const changed = new Set<WorldStateKey>();
        if (
          action.showBuildGrid !== undefined &&
          this.worldState.showBuildGrid !== action.showBuildGrid
        ) {
          this.worldState = { ...this.worldState, showBuildGrid: action.showBuildGrid };
          changed.add('showBuildGrid');
        }
        if (
          action.showCollisionDebug !== undefined &&
          this.worldState.showCollisionDebug !== action.showCollisionDebug
        ) {
          this.worldState = {
            ...this.worldState,
            showCollisionDebug: action.showCollisionDebug,
          };
          changed.add('showCollisionDebug');
        }
        if (changed.size > 0) {
          this.notifyStateChange(changed);
        }
        break;
      }

      case 'world/structuresSynced':
        this.worldState = { ...this.worldState, structures: action.structures };
        if (action.layoutChanged !== false) {
          this.syncPredictorStructureColliders();
        }
        this.notifyStateChange(new Set<WorldStateKey>(['structures']));
        break;

      case 'world/projectilesSynced':
        this.worldState = { ...this.worldState, projectiles: action.projectiles };
        this.notifyStateChange(new Set<WorldStateKey>(['projectiles']));
        break;

      case 'world/npcsSynced':
        this.worldState = { ...this.worldState, npcs: action.npcs };
        this.syncPredictorActorColliders();
        this.notifyStateChange(new Set<WorldStateKey>(['npcs']));
        break;

      case 'world/aimPointUpdated':
        this.worldState = { ...this.worldState, aimGroundPoint: action.point };
        this.notifyStateChange(new Set<WorldStateKey>(['aimGroundPoint']));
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
        this.buildInputActive = action.active;
        if (action.active) {
          this.aimReticle.visible = false;
        }
        this.cameraRig.setInputSuspended(this.buildInputActive || this.uiInputSuspended);
        break;

      case 'ui/inputSuspendedSet':
        this.uiInputSuspended = action.suspended;
        if (action.suspended) {
          this.aimReticle.visible = false;
        }
        this.cameraRig.setInputSuspended(this.buildInputActive || this.uiInputSuspended);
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
   * Computes aim yaw/pitch from pointer coordinates (3/4 ground raycast) or crosshair (OTS).
   * Always uses Y = 0 ground plane so the shot direction matches the ground reticle exactly.
   */
  computeAimFromPointer(
    clientX?: number,
    clientY?: number
  ): { aimYaw: number; aimPitch: number; aimPoint: Vec3 | null } {
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      this.lastPointerClientPos = { x: clientX, y: clientY };
    }
    const modeId = this.cameraRig.getModeId();
    const local = findLocalPlayer(this.getRenderWorldState());
    if (modeId === 'third-person') {
      const ctx = this.cameraRig.getMovementContext();
      return {
        aimYaw: ctx.facingYawOverride ?? normalizeYaw(ctx.cameraYaw + Math.PI),
        aimPitch: this.cameraRig.getAimPitch(),
        aimPoint: null,
      };
    }

    let aimPoint: Vec3 | null = this.lastAimPoint;
    const pointer =
      typeof clientX === 'number' && typeof clientY === 'number'
        ? { x: clientX, y: clientY }
        : this.lastPointerClientPos;
    if (pointer) {
      const ground = this.screenToGroundPoint(pointer.x, pointer.y);
      if (ground) {
        aimPoint = { x: ground.x, y: 0.03, z: ground.z };
        this.lastAimPoint = aimPoint;
      }
    }

    if (!local || !aimPoint) {
      return {
        aimYaw: local?.rotationY ?? 0,
        aimPitch: 0,
        aimPoint,
      };
    }

    const dx = aimPoint.x - local.x;
    const dz = aimPoint.z - local.z;
    if (Math.hypot(dx, dz) < 0.05) {
      return {
        aimYaw: local.rotationY ?? 0,
        aimPitch: 0,
        aimPoint,
      };
    }

    return {
      aimYaw: normalizeYaw(Math.atan2(dx, dz)),
      aimPitch: 0,
      aimPoint,
    };
  }

  /**
   * Re-evaluates aim using the latest known cursor screen coordinates and current camera/player pose.
   */
  computeCurrentAim(): { aimYaw: number; aimPitch: number; aimPoint: Vec3 | null } {
    return this.computeAimFromPointer(
      this.lastPointerClientPos?.x,
      this.lastPointerClientPos?.y
    );
  }

  isLocalAttacking(): boolean {
    return this.localPredictor.isAttackAimLocked();
  }

  updateLocalAttackAim(aimYaw: number): void {
    this.localPredictor.updateAttackAimYaw(aimYaw);
  }

  private updateGroundAimReticle(): void {
    if (
      this.buildInputActive ||
      this.uiInputSuspended ||
      this.cameraRig.getModeId() !== 'three-quarter' ||
      !this.lastPointerClientPos
    ) {
      this.aimReticle.visible = false;
      return;
    }
    const ground = this.screenToGroundPoint(
      this.lastPointerClientPos.x,
      this.lastPointerClientPos.y
    );
    if (!ground) {
      this.aimReticle.visible = false;
      return;
    }
    this.lastAimPoint = { x: ground.x, y: 0.03, z: ground.z };
    this.aimReticle.position.set(ground.x, 0.03, ground.z);
    this.aimReticle.visible = true;
  }

  getPlayerSocketWorldPosition(
    sessionId: string,
    socketName: CharacterSocketName | string
  ): Vec3 | null {
    const layer = this.layers.find((entry) => entry.id === 'players') as
      | (SceneLayer & {
          getSocketWorldPosition?: (id: string, socket: string) => Vec3 | null;
        })
      | undefined;
    return layer?.getSocketWorldPosition?.(sessionId, socketName) ?? null;
  }

  getLocalPlayerPosition(): Vec3 | null {
    const local = findLocalPlayer(this.getRenderWorldState());
    return local ? { x: local.x, y: local.y, z: local.z } : null;
  }

  getStructureColliders(): readonly WorldBox[] {
    return this.structureColliders;
  }

  getMapCollision(): MapCollisionData {
    return this.mapCollision;
  }

  getActiveMapId(): string {
    return this.activeMap.id;
  }

  getMinimapSnapshot(): MinimapSnapshot {
    const state = this.getRenderWorldState();
    const resources = state.resources ?? createInitialResourceSnapshots(this.activeMap);

    return {
      mapId: this.activeMap.id,
      mapName: this.activeMap.name,
      mapSize: this.activeMap.playableSize,
      cameraYaw: this.cameraRig.getCameraYaw(),
      players: state.players.map((p) => ({
        sessionId: p.sessionId,
        x: p.x,
        z: p.z,
        rotationY: p.rotationY ?? 0,
        color: p.color,
        alive: p.alive !== false && p.action !== 'downed',
        isLocal: Boolean(p.isLocal),
      })),
      npcs: (state.npcs ?? []).map((n) => ({
        id: n.id,
        x: n.x,
        z: n.z,
        alive: n.alive,
        role: n.role,
        isBoss: n.isBoss,
      })),
      structures: (state.structures ?? []).map((s) => {
        const def = getStructureDefinition(s.structureId);
        return {
          id: s.id,
          x: s.x,
          z: s.z,
          rotationY: s.rotationY,
          widthCells: def?.gridFootprint.widthCells ?? 1,
          depthCells: def?.gridFootprint.depthCells ?? 1,
          isCenterBase: Boolean(def?.isCenterBase),
        };
      }),
      resources: resources.map((r) => ({
        id: r.id,
        resourceType: r.resourceType,
        x: r.x,
        z: r.z,
        depleted: r.remaining <= 0,
      })),
    };
  }

  getDebugStats(): EngineDebugStats {
    const info = this.renderer.info;
    const mapLayer = this.layers.find((layer) => layer.id === 'world-map') as
      | (SceneLayer & {
          getMapRenderStats?: () => {
            mapPropCount: number;
            resourceCount: number;
            instancedBatchCount: number;
          };
        })
      | undefined;
    const mapStats = mapLayer?.getMapRenderStats?.() ?? {
      mapPropCount: 0,
      resourceCount: 0,
      instancedBatchCount: 0,
    };

    const avgMs = Math.max(0.1, this.smoothedFrameMs);
    return {
      fps: Math.round(1000 / avgMs),
      frameTimeMs: Math.round(avgMs * 10) / 10,
      maxFrameTimeMs: Math.round(this.maxFrameMs * 10) / 10,
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      lines: info?.render?.lines ?? 0,
      points: info?.render?.points ?? 0,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      programs: info?.programs?.length ?? 0,
      mapId: this.activeMap.id,
      mapSize: this.activeMap.playableSize,
      playerCount: this.worldState.players.length,
      structureCount: this.worldState.structures?.length ?? 0,
      npcCount: this.worldState.npcs?.length ?? 0,
      projectileCount: this.worldState.projectiles?.length ?? 0,
      resourceCount: mapStats.resourceCount,
      mapPropCount: mapStats.mapPropCount,
      instancedBatchCount: mapStats.instancedBatchCount,
    };
  }

  /**
   * Attempts to trigger or buffer a local attack strictly gated by animation cadence.
   * Returns null when spam-clicking faster than animation speed.
   */
  tryTriggerLocalAttack(
    sessionId: string,
    weaponStyle: WeaponStyle,
    aimYaw?: number
  ): { step: 1 | 2; comboDelaySeconds: number } | null {
    if (this.disposed || this.localSimulationMode === 'none') {
      return null;
    }
    const step = this.localPredictor.triggerAttack(weaponStyle, undefined, aimYaw);
    if (step === null) {
      return null;
    }
    const buffered = step === 2 && this.localPredictor.isComboBuffered();
    const comboDelaySeconds = buffered
      ? this.localPredictor.getBufferedComboDelaySeconds()
      : 0;
    this.emitEvent(
      {
        type: 'evt:player:attack',
        sessionId,
        comboStep: step,
        buffered,
        weaponStyle,
        aimYaw,
      },
      true
    );
    return { step, comboDelaySeconds };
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

  getMaxFps(): number | null {
    return this.maxFps;
  }

  applyGraphicsSettings(settings: {
    graphicsQuality: 'low' | 'medium' | 'high';
    resolutionScale: '100' | '85' | '70';
    shadowsEnabled: boolean;
    fpsLimit?: '30' | '60' | 'uncapped';
  }): void {
    if (this.disposed) {
      return;
    }
    this.maxFps =
      settings.fpsLimit === '30'
        ? 30
        : settings.fpsLimit === 'uncapped'
          ? null
          : 60;

    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    let qualityRatioCap: number;
    if (isCoarsePointer) {
      qualityRatioCap =
        settings.graphicsQuality === 'low'
          ? 0.85
          : settings.graphicsQuality === 'medium'
            ? 1.0
            : 1.25;
    } else {
      qualityRatioCap =
        settings.graphicsQuality === 'low'
          ? 1.0
          : settings.graphicsQuality === 'medium'
            ? 1.25
            : 1.5;
    }

    const scaleFactor = Number(settings.resolutionScale) / 100;
    const safeScale = Number.isFinite(scaleFactor) ? Math.max(0.5, Math.min(1, scaleFactor)) : 1;
    const deviceRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const pixelRatio = Math.max(0.75, Math.min(deviceRatio, qualityRatioCap) * safeScale);

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    this.renderer.shadowMap.type =
      settings.graphicsQuality === 'high'
        ? THREE.PCFSoftShadowMap
        : THREE.PCFShadowMap;
    this.renderer.shadowMap.needsUpdate = true;

    const shadowMapSize = settings.graphicsQuality === 'low' ? 512 : 1024;

    const envLayer = this.layers.find((layer) => layer.id === 'environment') as
      | (SceneLayer & { setShadowOptions?: (enabled: boolean, size?: number) => void })
      | undefined;
    envLayer?.setShadowOptions?.(settings.shadowsEnabled, shadowMapSize);
    this.handleResize();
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

    const frameMs = dtSeconds * 1000;
    if (frameMs > 0) {
      this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + frameMs * 0.1;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - this.lastMaxResetMs > 2000) {
        this.maxFrameMs = frameMs;
        this.lastMaxResetMs = now;
      } else if (frameMs > this.maxFrameMs) {
        this.maxFrameMs = frameMs;
      }
    }
  }

  start(): void {
    if (this.disposed || this.rafId !== null) {
      return;
    }
    const now = performance.now();
    this.lastTimestampMs = now;
    this.lastRenderedAtMs = now;
    const tick = (timestampMs: number): void => {
      if (this.disposed) {
        return;
      }
      this.rafId = window.requestAnimationFrame(tick);

      if (typeof document !== 'undefined' && document.hidden) {
        this.lastTimestampMs = timestampMs;
        this.lastRenderedAtMs = timestampMs;
        return;
      }

      if (this.maxFps !== null && this.maxFps > 0) {
        const minIntervalMs = 1000 / this.maxFps;
        if (timestampMs - this.lastRenderedAtMs < minIntervalMs - 1.5) {
          return;
        }
      }

      const rawDt = (timestampMs - this.lastTimestampMs) / 1000;
      const dtSeconds = Math.min(Math.max(rawDt, 0), 0.1);
      this.lastTimestampMs = timestampMs;
      this.lastRenderedAtMs = timestampMs;

      this.renderFrame(dtSeconds);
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
    const canvasEl = this.renderer.domElement;
    canvasEl?.removeEventListener?.('pointermove', this.handlePointerMoveAim);
    canvasEl?.removeEventListener?.('pointerdown', this.handlePointerMoveAim);
    canvasEl?.removeEventListener?.('pointerleave', this.handlePointerLeaveAim);
    this.scene.remove(this.aimReticle);
    for (const geo of this.aimReticleGeometries) {
      geo.dispose();
    }
    for (const mat of this.aimReticleMaterials) {
      mat.dispose();
    }
    this.aimReticleGeometries.length = 0;
    this.aimReticleMaterials.length = 0;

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
    const keys = new Set<WorldStateKey>(['players', 'mapId']);
    if (this.worldState.resources !== undefined) {
      keys.add('resources');
    }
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
    if (this.worldState.showBuildGrid !== undefined) {
      keys.add('showBuildGrid');
    }
    if (this.worldState.showCollisionDebug !== undefined) {
      keys.add('showCollisionDebug');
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
      this.syncPredictorMapColliders();
      this.localPredictor.setStructureColliders(this.structureColliders);
      this.rebuildSolidBoxGrid();
      this.syncPredictorActorColliders();
    }
  }

  private rebuildSolidBoxGrid(): void {
    const mapBoxes = this.mapCollision.movementBoxes;
    const merged =
      mapBoxes.length > 0
        ? [...this.structureColliders, ...mapBoxes]
        : this.structureColliders;
    this.solidBoxGrid = merged.length > 0 ? buildSpatialBoxGrid(merged) : null;
    this.localPredictor.setSolidBoxGrid(this.solidBoxGrid);
  }

  private rebuildMapCollision(): void {
    this.mapCollision = buildMapColliders(this.activeMap, this.worldState.resources);
    this.syncPredictorMapColliders();
    this.rebuildSolidBoxGrid();
  }

  private syncPredictorMapColliders(): void {
    this.localPredictor.setMapCollision(
      this.mapCollision.mapSize,
      this.mapCollision.movementBoxes,
      this.mapCollision.movementCircles
    );
  }

  private syncPredictorStructureColliders(): void {
    const structures = this.worldState.structures ?? [];
    this.structureColliders =
      structures.length > 0
        ? buildStructureColliders(structures, getStructureDefinition)
        : [];
    this.localPredictor.setStructureColliders(this.structureColliders);
    this.rebuildSolidBoxGrid();
  }

  private syncPredictorActorColliders(): void {
    const actors: CircleCollider2D[] = [];
    for (const player of this.worldState.players) {
      if (player.isLocal || player.alive === false || player.action === 'downed') {
        continue;
      }
      actors.push({
        id: player.sessionId,
        x: player.x,
        z: player.z,
        radius: PLAYER_COLLISION_RADIUS,
      });
    }
    for (const npc of this.worldState.npcs ?? []) {
      if (!npc.alive || npc.role === 'defender') {
        continue;
      }
      const arch = npc.archetypeId ? getNpcArchetype(npc.archetypeId) : undefined;
      actors.push({
        id: npc.id,
        x: npc.x,
        z: npc.z,
        radius: arch?.collisionRadius ?? NPC_COLLISION_RADIUS,
      });
    }
    this.localPredictor.setActorColliders(actors);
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
        jump: Boolean(keys.jump),
        cameraYaw: movementContext.cameraYaw,
        // [CAMERA_VIEW: third-person]
        aimRotationY: movementContext.facingYawOverride,
      },
      dtSeconds
    );
    this.updateGroundAimReticle();
    if (this.localPredictor.isAttackAimLocked()) {
      const liveAim = this.computeCurrentAim();
      this.localPredictor.updateAttackAimYaw(liveAim.aimYaw);
    }
  }

  private notifyStateChange(changed: ReadonlySet<WorldStateKey>): void {
    const renderState = this.getRenderWorldState();
    for (const layer of this.layers) {
      if (layer.onStateChange && isLayerSubscribedToAnyState(layer, changed)) {
        layer.onStateChange(changed, renderState);
      }
    }
  }

  private emitEvent(event: EngineEvent, skipLocalAttackPrediction = false): void {
    if (
      !skipLocalAttackPrediction &&
      event.type === 'evt:player:attack' &&
      this.localSimulationMode !== 'none'
    ) {
      const localPlayer = findLocalPlayer(this.worldState);
      if (localPlayer && event.sessionId === localPlayer.sessionId) {
        this.localPredictor.triggerAttack(
          event.weaponStyle ?? localPlayer.weaponStyle ?? 'unarmed',
          event.comboStep,
          event.aimYaw
        );
      }
    }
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
