import * as THREE from 'three';
import {
  NPC_COLLISION_RADIUS,
  PLAYGROUND_DEFAULT_MAP_ID,
  WorldCollisionIndex,
  collectActorColliders,
  computeMapPlayerSpawnPosition,
  getMapDefinition,
  getNpcArchetype,
  getPlaygroundDefaultMapDefinition,
  getStructureDefinition,
  resolveWeaponDefinition,
  type CharacterSocketName,
  type MapCollisionData,
  type MapDefinition,
  type PlayerInputPayload,
  type SkillCastPolicy,
  type Vec3,
  type WeaponId,
  type WeaponStyle,
  type WorldBox,
} from '@average.dev/palisade-shared';
import type {
  CameraModeId,
  CameraMovementContext,
  CameraTarget,
} from '../camera/CameraMode';
import { CameraRig } from '../camera/CameraRig';
import { ControlsLockController } from '../input/ControlsLock';
import type { MovementKeyState } from '../input/KeyboardMovementInput';
import type { MinimapSnapshot } from '../minimap/MinimapTypes';
import { buildMinimapSnapshot } from '../minimap/buildMinimapSnapshot';
import { LocalPlayerPredictor } from '../prediction/LocalPlayerPredictor';
import { PostProcessingPipeline } from '../postprocessing/PostProcessingPipeline';
import { createWebGLRenderer } from '../utils/threeUtils';
import { AimController } from './AimController';
import type {
  EngineAction,
  EngineDebugStats,
  EngineEvent,
  EngineUiSnapshot,
  LocalSimulationMode,
} from './EngineActions';
import {
  applyRendererGraphicsConfig,
  resolveGraphicsConfig,
  type GraphicsSettingsInput,
} from './GraphicsConfig';
import { DefaultRenderPoseRegistry } from './RenderPoseRegistry';
import type {
  RenderPlayerCharacter,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from './SceneLayer';

export type { LocalSimulationMode } from './EngineActions';

export interface GameEngineOptions {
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
  return createWebGLRenderer(container, {
    maxPixelRatio: 1.5,
    toneMappingExposure: 1.05,
    shadowMapType: THREE.PCFSoftShadowMap,
  });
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
 * Pure Three.js engine decoupled from React, Chakra, Colyseus, and preferences.
 * Manages the WebGL renderer, camera rig, aim raycasting, pose registry,
 * local prediction/simulation, RAF loop, typed EngineAction dispatch, and
 * subscription-based SceneLayer modules.
 */
export class GameEngine {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly postProcessing: PostProcessingPipeline;
  private readonly cameraRig: CameraRig;
  private bloomEnabledPref = false;
  private bloomQualityMultiplier = 0;
  private readonly poses = new DefaultRenderPoseRegistry();
  private readonly aimController: AimController;
  private readonly controlsLock = new ControlsLockController();
  private readonly localPredictor = new LocalPlayerPredictor();
  private readonly layers: SceneLayer[] = [];
  private readonly tickLayers: SceneLayer[] = [];
  private readonly uiListeners = new Set<() => void>();
  private readonly externalPointerLockChange: ((locked: boolean) => void) | undefined;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly collisionIndex: WorldCollisionIndex;
  private activeMap: MapDefinition;
  private buildInputActive = false;
  private uiInputSuspended = false;
  private smoothedFrameMs = 16.6;
  private maxFrameMs = 16.6;
  private lastMaxResetMs = 0;

  private localSimulationMode: LocalSimulationMode;
  private movementInputProvider: (() => MovementKeyState | null) | null;
  private worldState: WorldRenderState;
  private cachedRenderState: WorldRenderState;
  private cachedRenderPlayers: RenderPlayerCharacter[] = [];
  private predictedLocalSlot: RenderPlayerCharacter | null = null;
  private renderStateDirty = true;
  private uiSnapshot: EngineUiSnapshot;
  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private lastRenderedAtMs = 0;
  private maxFps: number | null = 60;
  private disposed = false;

  constructor(options: GameEngineOptions) {
    this.container = options.container;
    this.worldState = {
      ...options.initialState,
      mapId: options.initialState?.mapId ?? PLAYGROUND_DEFAULT_MAP_ID,
      players: options.initialState?.players ?? [],
    };
    this.cachedRenderState = this.worldState;
    this.activeMap =
      getMapDefinition(this.worldState.mapId) ?? getPlaygroundDefaultMapDefinition();
    this.collisionIndex = new WorldCollisionIndex(
      this.activeMap,
      this.worldState.resources,
      getStructureDefinition
    );
    if (this.worldState.structures) {
      this.collisionIndex.setStructures(this.worldState.structures, getStructureDefinition);
    }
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
    this.postProcessing = new PostProcessingPipeline(
      this.renderer,
      this.scene,
      this.camera
    );
    this.postProcessing.setSize(width, height, this.renderer.getPixelRatio?.() ?? 1);

    this.syncLocalPredictorFromWorldState(this.worldState);
    this.syncPredictorCollision();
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

    this.aimController = new AimController(
      this.camera,
      this.renderer.domElement ?? null,
      () => this.aimController.updateReticle(this.cameraRig, this.isReticleSuppressed())
    );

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
      case 'world/playersSynced': {
        this.worldState = { ...this.worldState, players: action.players };
        this.renderStateDirty = true;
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
          ...(action.resources !== undefined
            ? { resources: action.resources }
            : mapChanged
              ? { resources: undefined }
              : {}),
        };
        this.renderStateDirty = true;
        this.rebuildMapCollision();
        this.syncPostProcessing();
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
        this.renderStateDirty = true;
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
          this.renderStateDirty = true;
          this.notifyStateChange(changed);
        }
        break;
      }

      case 'world/structuresSynced':
        this.worldState = { ...this.worldState, structures: action.structures };
        this.renderStateDirty = true;
        if (action.layoutChanged !== false) {
          this.syncPredictorStructureColliders();
        }
        this.notifyStateChange(new Set<WorldStateKey>(['structures']));
        break;

      case 'world/projectilesSynced':
        this.worldState = { ...this.worldState, projectiles: action.projectiles };
        this.renderStateDirty = true;
        this.notifyStateChange(new Set<WorldStateKey>(['projectiles']));
        break;

      case 'world/npcsSynced':
        this.worldState = { ...this.worldState, npcs: action.npcs };
        this.renderStateDirty = true;
        this.syncPredictorActorColliders();
        this.notifyStateChange(new Set<WorldStateKey>(['npcs']));
        break;

      case 'build/previewUpdated':
        this.worldState = { ...this.worldState, buildPreview: action.preview };
        this.renderStateDirty = true;
        this.notifyStateChange(new Set<WorldStateKey>(['buildPreview']));
        break;

      case 'build/structureSelected':
        if (this.worldState.selectedStructureId === action.structureId) {
          return;
        }
        this.worldState = {
          ...this.worldState,
          selectedStructureId: action.structureId,
          selectedStructureIds: action.structureId ? [action.structureId] : [],
        };
        this.renderStateDirty = true;
        this.notifyStateChange(
          new Set<WorldStateKey>(['selectedStructureId', 'selectedStructureIds'])
        );
        break;

      case 'build/structuresSelected':
        this.worldState = {
          ...this.worldState,
          selectedStructureIds: action.structureIds,
          selectedStructureId: action.structureIds[0] ?? null,
        };
        this.renderStateDirty = true;
        this.notifyStateChange(
          new Set<WorldStateKey>(['selectedStructureId', 'selectedStructureIds'])
        );
        break;

      case 'world/spawnGateSynced':
        if (this.worldState.spawnGateOpen === action.open) {
          return;
        }
        this.worldState = { ...this.worldState, spawnGateOpen: action.open };
        this.renderStateDirty = true;
        this.notifyStateChange(new Set<WorldStateKey>(['spawnGateOpen']));
        break;

      case 'build/structureHovered':
        if (this.worldState.hoveredStructureId === action.structureId) {
          return;
        }
        this.worldState = {
          ...this.worldState,
          hoveredStructureId: action.structureId,
        };
        this.renderStateDirty = true;
        this.notifyStateChange(new Set<WorldStateKey>(['hoveredStructureId']));
        break;

      case 'build/inputModeChanged':
        this.buildInputActive = action.active;
        if (action.active) {
          this.aimController.hideReticle();
        }
        this.cameraRig.setBuildModeActive(action.active);
        break;

      case 'ui/inputSuspendedSet':
        this.uiInputSuspended = action.suspended;
        if (action.suspended) {
          this.aimController.hideReticle();
        }
        this.cameraRig.setInputSuspended(
          action.suspended || this.controlsLock.isLocked('camera')
        );
        break;

      case 'controls/lockSet':
        this.controlsLock.setLock(action.reason, action.locked, action.scopes);
        this.localPredictor.setExternalMovementLocked(
          this.controlsLock.isLocked('movement')
        );
        this.cameraRig.setInputSuspended(
          this.uiInputSuspended || this.controlsLock.isLocked('camera')
        );
        this.renderStateDirty = true;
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

  screenToGroundPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    return this.aimController.screenToGroundPoint(clientX, clientY);
  }

  computeAimFromPointer(
    clientX?: number,
    clientY?: number
  ): { aimYaw: number; aimPitch: number; aimPoint: Vec3 | null } {
    const local = findLocalPlayer(this.getRenderWorldState());
    return this.aimController.computeAim(this.cameraRig, local, clientX, clientY);
  }

  computeCurrentAim(): { aimYaw: number; aimPitch: number; aimPoint: Vec3 | null } {
    const local = findLocalPlayer(this.getRenderWorldState());
    return this.aimController.computeCurrentAim(this.cameraRig, local);
  }

  isLocalAttacking(): boolean {
    return this.localPredictor.isAttackAimLocked();
  }

  isLocalSkillCasting(): boolean {
    return this.localPredictor.isSkillCastLocked();
  }

  isControlsMovementLocked(): boolean {
    return (
      this.controlsLock.isLocked('movement') ||
      this.localPredictor.isSkillMovementLocked()
    );
  }

  isControlsActionsLocked(): boolean {
    return (
      this.controlsLock.isLocked('actions') ||
      this.localPredictor.isSkillBasicActionBlocked()
    );
  }

  isLocalSkillMovementLocked(): boolean {
    return this.localPredictor.isSkillMovementLocked();
  }

  isLocalSkillAimTracking(): boolean {
    return this.localPredictor.isSkillAimTracking();
  }

  lockLocalSkillCast(
    durationSeconds: number,
    aimYaw?: number,
    policy?: SkillCastPolicy
  ): void {
    if (
      this.disposed ||
      this.localSimulationMode === 'none' ||
      this.isControlsActionsLocked()
    ) {
      return;
    }
    this.localPredictor.lockSkillCast(durationSeconds, aimYaw, undefined, policy);
    this.renderStateDirty = true;
  }

  updateLocalAttackAim(aimYaw: number): void {
    this.localPredictor.updateAttackAimYaw(aimYaw);
    this.renderStateDirty = true;
  }

  getPlayerSocketWorldPosition(
    sessionId: string,
    socketName: CharacterSocketName | string
  ): Vec3 | null {
    return this.poses.getPlayerSocketWorldPosition(sessionId, socketName);
  }

  getLocalPlayerPosition(): Vec3 | null {
    const local = findLocalPlayer(this.getRenderWorldState());
    return local ? { x: local.x, y: local.y, z: local.z } : null;
  }

  /**
   * Returns IDs of all structures whose projected center lies inside the given
   * viewport client-coordinate rectangle (used by Shift-drag marquee multi-select).
   */
  getStructureIdsInScreenRect(rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }): string[] {
    const structures = this.worldState.structures;
    const canvas = this.renderer.domElement;
    if (!structures || structures.length === 0 || !canvas) {
      return [];
    }
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      return [];
    }
    const ids: string[] = [];
    const proj = new THREE.Vector3();
    for (const s of structures) {
      proj.set(s.x, (s.y ?? 0) + 1.0, s.z).project(this.camera);
      if (proj.z < -1 || proj.z > 1) {
        continue;
      }
      const sx = bounds.left + (proj.x * 0.5 + 0.5) * bounds.width;
      const sy = bounds.top + (-proj.y * 0.5 + 0.5) * bounds.height;
      if (sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom) {
        ids.push(s.id);
      }
    }
    return ids;
  }

  getStructureColliders(): readonly WorldBox[] {
    return this.collisionIndex.getStructureColliders();
  }

  getMapCollision(): MapCollisionData {
    return this.collisionIndex.getMapCollision();
  }

  getActiveMapId(): string {
    return this.activeMap.id;
  }

  getMinimapSnapshot(): MinimapSnapshot {
    return buildMinimapSnapshot(
      this.getRenderWorldState(),
      this.activeMap,
      this.cameraRig.getCameraYaw(),
      this.cameraRig.getModeId()
    );
  }

  getDebugStats(): EngineDebugStats {
    const info = this.renderer.info;
    let mapPropCount = 0;
    let resourceCount = 0;
    let instancedBatchCount = 0;
    for (let i = 0; i < this.layers.length; i += 1) {
      const layerStats = this.layers[i].getRenderStats?.();
      if (!layerStats) {
        continue;
      }
      mapPropCount += layerStats.mapPropCount ?? 0;
      resourceCount += layerStats.resourceCount ?? 0;
      instancedBatchCount += layerStats.instancedBatchCount ?? 0;
    }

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
      resourceCount,
      mapPropCount,
      instancedBatchCount,
    };
  }

  tryTriggerLocalAttack(
    sessionId: string,
    weaponStyle: WeaponStyle,
    aimYaw?: number,
    weaponId?: WeaponId
  ): { step: 1 | 2; comboDelaySeconds: number } | null {
    if (
      this.disposed ||
      this.localSimulationMode === 'none' ||
      this.isControlsActionsLocked()
    ) {
      return null;
    }
    const weaponDef = resolveWeaponDefinition(weaponId, weaponStyle);
    const step = this.localPredictor.triggerAttack(weaponDef.style, undefined, aimYaw);
    if (step === null) {
      return null;
    }
    this.renderStateDirty = true;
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
        weaponStyle: weaponDef.style,
        weaponId: weaponDef.id,
        aimYaw,
      },
      true
    );
    return { step, comboDelaySeconds };
  }

  screenToStructureId(clientX: number, clientY: number): string | null {
    if (!this.aimController.setRaycasterFromClientPoint(clientX, clientY)) {
      return null;
    }
    const raycaster = this.aimController.getRaycaster();
    for (let i = this.layers.length - 1; i >= 0; i -= 1) {
      const picked = this.layers[i].pickStructure?.(raycaster);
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
    this.postProcessing.setSize(width, height, this.renderer.getPixelRatio?.() ?? 1);
    this.aimController.invalidateRect();
  }

  getMaxFps(): number | null {
    return this.maxFps;
  }

  applyGraphicsSettings(settings: GraphicsSettingsInput): void {
    if (this.disposed) {
      return;
    }
    const resolved = resolveGraphicsConfig(settings);
    this.maxFps = resolved.maxFps;
    this.bloomEnabledPref = resolved.bloomEnabled;
    this.bloomQualityMultiplier = resolved.bloomQualityMultiplier;
    applyRendererGraphicsConfig(this.renderer, resolved);
    this.syncPostProcessing();
    for (let i = 0; i < this.layers.length; i += 1) {
      this.layers[i].onGraphicsSettingsChanged?.(resolved);
    }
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
      const { facingYawOverride } = this.cameraRig.getMovementContext();
      if (facingYawOverride !== undefined) {
        this.localPredictor.setFacingYawOverride(facingYawOverride);
        this.renderStateDirty = true;
        renderState = this.getRenderWorldState();
      }
    }

    for (let i = 0; i < this.tickLayers.length; i += 1) {
      this.tickLayers[i].onTick?.(dtSeconds, renderState);
    }
    this.postProcessing.render();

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
    this.aimController.dispose();
    this.cameraRig.dispose();
    this.controlsLock.clear();
    this.uiListeners.clear();

    for (let i = this.layers.length - 1; i >= 0; i -= 1) {
      this.layers[i].dispose();
    }
    this.layers.length = 0;
    this.tickLayers.length = 0;
    this.poses.registerPlayerPoseProvider(null);
    this.poses.registerNpcPoseProvider(null);

    this.postProcessing.dispose();
    this.renderer.dispose();
    const canvas = this.renderer.domElement;
    if (canvas && canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }

  private isReticleSuppressed(): boolean {
    return this.buildInputActive || this.uiInputSuspended;
  }

  private getContext(): SceneContext {
    return {
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
      poses: this.poses,
      getAimReticleState: () => this.aimController.getReticleState(),
      emitEvent: (event) => this.emitEvent(event),
    };
  }

  private syncPostProcessing(): void {
    const pp = this.activeMap.environment.postProcessing;
    const baseStrength = pp?.bloomStrength ?? 0.36;
    this.postProcessing.configure({
      enabled: this.bloomEnabledPref && this.bloomQualityMultiplier > 0,
      bloomStrength: baseStrength * this.bloomQualityMultiplier,
      bloomThreshold: pp?.bloomThreshold ?? 0.88,
      bloomRadius: pp?.bloomRadius ?? 0.45,
    });
  }

  private getPopulatedStateKeys(): Set<WorldStateKey> {
    const keys = new Set<WorldStateKey>(['players', 'mapId']);
    if (this.worldState.resources !== undefined) {
      keys.add('resources');
    }
    if (this.worldState.structures !== undefined) {
      keys.add('structures');
    }
    if (this.worldState.projectiles !== undefined) {
      keys.add('projectiles');
    }
    if (this.worldState.npcs !== undefined) {
      keys.add('npcs');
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
    this.renderStateDirty = true;
    if (mode === 'none') {
      this.localPredictor.reset();
    } else {
      this.syncLocalPredictorFromWorldState(this.worldState);
      this.syncPredictorCollision();
      this.syncPredictorActorColliders();
    }
  }

  private syncPredictorCollision(): void {
    const mapCol = this.collisionIndex.getMapCollision();
    this.localPredictor.setMapCollision(
      mapCol.mapSize,
      mapCol.movementBoxes,
      mapCol.movementCircles,
      mapCol.voidFall
    );
    this.localPredictor.setStructureColliders(this.collisionIndex.getStructureColliders());
    this.localPredictor.setSolidBoxGrid(this.collisionIndex.getSolidBoxGrid());
    this.localPredictor.setStaticCircleGrid(this.collisionIndex.getStaticCircleGrid());
  }

  private rebuildMapCollision(): void {
    this.collisionIndex.setMap(this.activeMap, this.worldState.resources);
    this.syncPredictorCollision();
  }

  private syncPredictorStructureColliders(): void {
    this.collisionIndex.setStructures(
      this.worldState.structures ?? [],
      getStructureDefinition
    );
    this.syncPredictorCollision();
  }

  private syncPredictorActorColliders(): void {
    const players = this.worldState.players.map((p) => ({
      id: p.sessionId,
      x: p.x,
      z: p.z,
      alive: p.alive !== false && p.action !== 'downed' && !p.isLocal,
    }));
    const npcs = (this.worldState.npcs ?? []).map((n) => {
      const arch = n.archetypeId ? getNpcArchetype(n.archetypeId) : undefined;
      return {
        id: n.id,
        x: n.x,
        z: n.z,
        alive: n.alive,
        role: n.role,
        collisionRadius: arch?.collisionRadius ?? NPC_COLLISION_RADIUS,
      };
    });
    this.localPredictor.setActorColliders(collectActorColliders(players, npcs));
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
        ...(keys.moveX !== undefined ? { moveX: keys.moveX } : {}),
        ...(keys.moveZ !== undefined ? { moveZ: keys.moveZ } : {}),
        jump: Boolean(keys.jump),
        cameraYaw: movementContext.cameraYaw,
        aimRotationY: movementContext.facingYawOverride,
      },
      dtSeconds
    );
    this.renderStateDirty = true;
    this.aimController.updateReticle(this.cameraRig, this.isReticleSuppressed());
    if (this.localPredictor.isSkillAimTracking()) {
      const liveAim = this.computeCurrentAim();
      this.localPredictor.updateSkillAimYaw(liveAim.aimYaw);
      this.renderStateDirty = true;
    } else if (this.localPredictor.isAttackAimLocked()) {
      const liveAim = this.computeCurrentAim();
      this.localPredictor.updateAttackAimYaw(liveAim.aimYaw);
      this.renderStateDirty = true;
    }
  }

  private notifyStateChange(changed: ReadonlySet<WorldStateKey>): void {
    const renderState = this.getRenderWorldState();
    for (let i = 0; i < this.layers.length; i += 1) {
      const layer = this.layers[i];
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
        this.renderStateDirty = true;
      }
    }
    if (event.type === 'evt:player:skill_cast' && this.localSimulationMode !== 'none') {
      const localPlayer = findLocalPlayer(this.worldState);
      if (localPlayer && event.payload.sessionId === localPlayer.sessionId) {
        this.localPredictor.lockSkillCast(
          event.payload.castDurationSeconds,
          event.payload.aimYaw,
          this.localSimulationMode === 'networked'
            ? {
                x: event.payload.originX,
                y: event.payload.originY,
                z: event.payload.originZ,
              }
            : undefined,
          event.payload.castPolicy
        );
        this.renderStateDirty = true;
      }
    }
    if (event.type === 'evt:player:skill_launch' && this.localSimulationMode !== 'none') {
      const localPlayer = findLocalPlayer(this.worldState);
      if (localPlayer && event.payload.sessionId === localPlayer.sessionId) {
        this.localPredictor.updateSkillAimYaw(event.payload.aimYaw, true);
        this.renderStateDirty = true;
      }
    }
    if (event.type === 'evt:player:skill_impact') {
      this.cameraRig.addShakeImpulse(0.55);
    } else if (event.type === 'evt:npc:special_attack') {
      this.cameraRig.addShakeImpulse(0.42);
    } else if (event.type === 'evt:combat:hit') {
      if (event.payload.eliminated) {
        this.cameraRig.addShakeImpulse(0.38);
      } else {
        const localPlayer = findLocalPlayer(this.worldState);
        if (
          localPlayer &&
          (event.payload.targetId === localPlayer.sessionId ||
            event.payload.attackerId === localPlayer.sessionId)
        ) {
          this.cameraRig.addShakeImpulse(0.18);
        }
      }
    }
    const renderState = this.getRenderWorldState();
    for (let i = 0; i < this.layers.length; i += 1) {
      const layer = this.layers[i];
      if (!layer.onEvent) {
        continue;
      }
      if (!layer.subscribedEvents || layer.subscribedEvents.includes(event.type)) {
        layer.onEvent(event, renderState);
      }
    }
  }

  private getRenderWorldState(): WorldRenderState {
    if (!this.renderStateDirty) {
      return this.cachedRenderState;
    }
    this.renderStateDirty = false;

    const predicted =
      this.localSimulationMode !== 'none' ? this.localPredictor.getState() : null;
    if (!predicted) {
      this.cachedRenderState = this.worldState;
      return this.cachedRenderState;
    }

    const srcPlayers = this.worldState.players;
    const outPlayers = this.cachedRenderPlayers;
    outPlayers.length = srcPlayers.length;
    for (let i = 0; i < srcPlayers.length; i += 1) {
      const player = srcPlayers[i];
      if (player.sessionId === predicted.sessionId) {
        if (!this.predictedLocalSlot) {
          this.predictedLocalSlot = { ...player };
        } else {
          Object.assign(this.predictedLocalSlot, player);
        }
        this.predictedLocalSlot.x = predicted.x;
        this.predictedLocalSlot.y = predicted.y;
        this.predictedLocalSlot.z = predicted.z;
        this.predictedLocalSlot.rotationY = predicted.rotationY;
        this.predictedLocalSlot.vx = predicted.vx;
        this.predictedLocalSlot.vz = predicted.vz;
        this.predictedLocalSlot.action = predicted.action;
        outPlayers[i] = this.predictedLocalSlot;
      } else {
        outPlayers[i] = player;
      }
    }

    this.cachedRenderState = {
      ...this.worldState,
      players: outPlayers,
    };
    return this.cachedRenderState;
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
