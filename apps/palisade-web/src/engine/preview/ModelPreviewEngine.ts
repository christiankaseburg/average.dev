import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AssetPreviewConfig } from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import {
  ModelAnimationController,
  type AnimationClipSummary,
  type AnimationSequenceStep,
} from '../animation/ModelAnimationController';

export interface ModelPreviewContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  primaryGroup: THREE.Group;
  getActiveInstance: () => InstantiatedModelAsset | null;
  getPrimaryBounds: () => THREE.Box3 | null;
  getAnimationController: () => ModelAnimationController | null;
}

/**
 * Optional extension hook allowing Studio viewers (characters, items, NPCs, structures)
 * to customize camera behavior, lighting, scale rulers, material overrides, or animations
 * without adding model-specific logic to ModelPreviewEngine.
 */
export interface ModelPreviewPlugin {
  readonly id: string;
  onAttach?(ctx: ModelPreviewContext): void;
  onAssetSet?(instance: InstantiatedModelAsset | null, ctx: ModelPreviewContext): void;
  onTick?(dtSeconds: number, ctx: ModelPreviewContext): void;
  onDispose?(ctx: ModelPreviewContext): void;
}

export interface ModelMetadata {
  triangles: number;
  vertices: number;
  dimensions: {
    width: number;
    height: number;
    depth: number;
  };
  fileBytes: number | null;
}

export interface ModelPreviewSnapshot {
  activeClip: string | null;
  isPlaying: boolean;
  loop: boolean;
  availableClips: AnimationClipSummary[];
  metadata: ModelMetadata | null;
}

/**
 * Computes triangle count, GPU vertex count, world-space bounding dimensions,
 * and optional manifest byte size for an instantiated preview model.
 */
export function computeModelMetadata(
  root: THREE.Object3D,
  fileBytes?: number | null
): ModelMetadata {
  let triangles = 0;
  let vertices = 0;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) {
      return;
    }
    const position = obj.geometry.getAttribute('position');
    if (!position) {
      return;
    }
    vertices += position.count;
    if (obj.geometry.index) {
      triangles += Math.floor(obj.geometry.index.count / 3);
    } else {
      triangles += Math.floor(position.count / 3);
    }
  });

  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  if (!bounds.isEmpty()) {
    bounds.getSize(size);
  }

  return {
    triangles,
    vertices,
    dimensions: {
      width: size.x,
      height: size.y,
      depth: size.z,
    },
    fileBytes:
      typeof fileBytes === 'number' && Number.isFinite(fileBytes) ? fileBytes : null,
  };
}

export interface ModelPreviewEngineOptions {
  container: HTMLElement;
  viewConfig?: AssetPreviewConfig;
  enableControls?: boolean;
  rendererFactory?: (container: HTMLElement) => THREE.WebGLRenderer;
}

const DEFAULT_CAMERA_DISTANCE = 3.4;
const DEFAULT_TARGET_Y = 0.88;
const DEFAULT_PEDESTAL_RADIUS = 1.2;

function createDefaultRenderer(container: HTMLElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);
  return renderer;
}

/**
 * Category-agnostic pure Three.js turntable preview engine supporting characters,
 * NPCs, handheld items (including socket attachments), and animated structures.
 */
export class ModelPreviewEngine {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls | null;
  private readonly primaryGroup: THREE.Group;
  private readonly pedestalGroup: THREE.Group;
  private readonly facingArrow: THREE.Group;
  private readonly gridHelper: THREE.GridHelper;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly listeners = new Set<() => void>();
  private readonly attachments: Array<{ parent: THREE.Object3D; instance: InstantiatedModelAsset }> = [];

  private activeInstance: InstantiatedModelAsset | null = null;
  private animationController: ModelAnimationController | null = null;
  private activePlugins: ModelPreviewPlugin[] = [];
  private defaultCameraPos = new THREE.Vector3(1.6, 1.55, 3.0);
  private defaultTarget = new THREE.Vector3(0, DEFAULT_TARGET_Y, 0);
  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private disposed = false;
  private snapshot: ModelPreviewSnapshot = {
    activeClip: null,
    isPlaying: false,
    loop: true,
    availableClips: [],
    metadata: null,
  };

  constructor(options: ModelPreviewEngineOptions) {
    this.container = options.container;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#18191b');
    this.scene.fog = new THREE.Fog('#18191b', 8, 22);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 80);
    const factory = options.rendererFactory ?? createDefaultRenderer;
    this.renderer = factory(this.container);
    this.renderer.setSize(width, height, false);

    this.addLights();

    this.pedestalGroup = new THREE.Group();
    this.pedestalGroup.name = 'PreviewPedestal';
    const discGeom = new THREE.CylinderGeometry(DEFAULT_PEDESTAL_RADIUS, DEFAULT_PEDESTAL_RADIUS * 1.04, 0.06, 32);
    const discMat = new THREE.MeshStandardMaterial({
      color: '#25272b',
      roughness: 0.72,
      metalness: 0.12,
    });
    const discMesh = new THREE.Mesh(discGeom, discMat);
    discMesh.position.y = -0.03;
    discMesh.receiveShadow = true;
    this.pedestalGroup.add(discMesh);
    this.scene.add(this.pedestalGroup);

    this.gridHelper = new THREE.GridHelper(6, 6, '#5c5549', '#2e3136');
    this.gridHelper.position.y = 0.002;
    this.scene.add(this.gridHelper);

    this.facingArrow = this.createFacingArrow();
    this.scene.add(this.facingArrow);

    this.primaryGroup = new THREE.Group();
    this.primaryGroup.name = 'PreviewPrimaryModel';
    this.scene.add(this.primaryGroup);

    if (options.enableControls !== false && this.renderer.domElement) {
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.enablePan = false;
      this.controls.minDistance = 0.9;
      this.controls.maxDistance = 24;
      this.controls.maxPolarAngle = Math.PI * 0.495;
    } else {
      this.controls = null;
    }

    this.configureView(options.viewConfig);
    this.resetCamera();

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.handleResize())
        : null;
    this.resizeObserver?.observe(this.container);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): ModelPreviewSnapshot {
    return this.snapshot;
  }

  configureView(config?: AssetPreviewConfig): void {
    const pedestalRadius = config?.pedestalSize ?? DEFAULT_PEDESTAL_RADIUS;
    const pedestalScale = pedestalRadius / DEFAULT_PEDESTAL_RADIUS;
    this.pedestalGroup.scale.set(pedestalScale, 1, pedestalScale);
    this.facingArrow.visible = config?.showFacingArrow ?? true;
    this.facingArrow.position.z = Math.max(0, pedestalRadius - DEFAULT_PEDESTAL_RADIUS);
    const distance = config?.cameraDistance ?? DEFAULT_CAMERA_DISTANCE;
    const targetY = this.defaultTarget.y;
    this.defaultCameraPos.set(distance * 0.48, targetY + distance * 0.24, distance * 0.85);
  }

  setAsset(
    instance: InstantiatedModelAsset | null,
    previewConfig?: AssetPreviewConfig
  ): void {
    if (this.disposed) {
      return;
    }

    this.clearAttachments();
    this.animationController?.dispose();
    this.animationController = null;
    if (this.activeInstance) {
      this.primaryGroup.remove(this.activeInstance.root);
      this.activeInstance.dispose();
      this.activeInstance = null;
    }

    if (!instance) {
      for (const plugin of this.activePlugins) {
        plugin.onAssetSet?.(null, this.getPluginContext());
      }
      this.updateSnapshot({
        activeClip: null,
        isPlaying: false,
        loop: this.snapshot.loop,
        availableClips: [],
        metadata: null,
      });
      return;
    }

    this.activeInstance = instance;
    this.primaryGroup.add(instance.root);

    // Center X/Z at 0 and ground bottom flush on Y = 0 using asset bounds.
    instance.root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(instance.root);
    if (!bounds.isEmpty()) {
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      bounds.getCenter(center);
      bounds.getSize(size);
      instance.root.position.set(-center.x, -bounds.min.y, -center.z);
      const heightRatio = previewConfig?.targetHeightRatio ?? 0.5;
      const targetY = Math.max(0.25, size.y * heightRatio);
      this.defaultTarget.set(0, targetY, 0);
      if (!previewConfig?.cameraDistance) {
        const autoDist = Math.max(1.8, Math.max(size.x, size.y, size.z) * 2.0);
        this.defaultCameraPos.set(autoDist * 0.48, targetY + autoDist * 0.24, autoDist * 0.85);
      }
    }

    this.configureView(previewConfig);
    this.resetCamera();
    for (const plugin of this.activePlugins) {
      plugin.onAssetSet?.(instance, this.getPluginContext());
    }

    const metadata = computeModelMetadata(instance.root, instance.bytes ?? null);
    this.snapshot = { ...this.snapshot, metadata };

    const controller = new ModelAnimationController(instance.root, instance.clips);
    controller.onFinished(() => {
      this.syncSnapshotFromController();
    });
    controller.onClipChange(() => {
      this.syncSnapshotFromController();
    });
    this.animationController = controller;
    this.syncSnapshotFromController();
  }

  /**
   * Attaches a secondary asset (e.g. potion bottle or sword) to a named socket/bone
   * node on the primary model (such as `HandSocket.R`).
   */
  attachToSocket(socketName: string, child: InstantiatedModelAsset): boolean {
    if (!this.activeInstance) {
      return false;
    }
    const socket = this.activeInstance.root.getObjectByName(socketName);
    if (!socket) {
      return false;
    }
    socket.add(child.root);
    this.attachments.push({ parent: socket, instance: child });
    return true;
  }

  clearAttachments(): void {
    for (const attachment of this.attachments) {
      attachment.parent.remove(attachment.instance.root);
      attachment.instance.dispose();
    }
    this.attachments.length = 0;
  }

  setPreviewPlugin(plugin: ModelPreviewPlugin | null): void {
    this.setPreviewPlugins(plugin ? [plugin] : []);
  }

  setPreviewPlugins(plugins: readonly ModelPreviewPlugin[]): void {
    if (this.disposed) {
      return;
    }
    const ctx = this.getPluginContext();
    for (const existing of this.activePlugins) {
      existing.onDispose?.(ctx);
    }
    this.activePlugins = [...plugins];
    for (const plugin of this.activePlugins) {
      plugin.onAttach?.(ctx);
      if (this.activeInstance) {
        plugin.onAssetSet?.(this.activeInstance, ctx);
      }
    }
  }

  playSequence(
    steps: readonly AnimationSequenceStep[],
    returnToClip?: string
  ): boolean {
    if (!this.animationController) {
      return false;
    }
    const played = this.animationController.playSequence(steps, returnToClip);
    if (played) {
      this.syncSnapshotFromController();
    }
    return played;
  }

  playClip(clipName: string, loop?: boolean, forceRestart = true): boolean {
    if (!this.animationController) {
      return false;
    }
    const played = this.animationController.play(clipName, {
      loop: loop ?? this.snapshot.loop,
      fadeSeconds: 0.12,
      forceRestart,
    });
    if (played) {
      this.syncSnapshotFromController();
    }
    return played;
  }

  stop(): void {
    if (!this.animationController) {
      return;
    }
    this.animationController.stop();
    this.syncSnapshotFromController();
  }

  setLoop(loop: boolean): void {
    if (this.animationController) {
      this.animationController.setLoop(loop);
      this.syncSnapshotFromController();
      return;
    }
    this.updateSnapshot({ ...this.snapshot, loop });
  }

  resetCamera(): void {
    this.camera.position.copy(this.defaultCameraPos);
    if (this.controls) {
      this.controls.target.copy(this.defaultTarget);
      this.controls.update();
      return;
    }
    this.camera.lookAt(this.defaultTarget);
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
    this.animationController?.update(dtSeconds);
    const pluginCtx = this.getPluginContext();
    for (const plugin of this.activePlugins) {
      plugin.onTick?.(dtSeconds, pluginCtx);
    }
    this.controls?.update();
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

  stopLoop(): void {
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
    this.stopLoop();
    this.resizeObserver?.disconnect();
    const pluginCtx = this.getPluginContext();
    for (const plugin of this.activePlugins) {
      plugin.onDispose?.(pluginCtx);
    }
    this.activePlugins = [];
    this.clearAttachments();
    this.animationController?.dispose();
    this.animationController = null;
    if (this.activeInstance) {
      this.primaryGroup.remove(this.activeInstance.root);
      this.activeInstance.dispose();
      this.activeInstance = null;
    }
    this.controls?.dispose();
    this.disposeSceneHelpers();
    this.listeners.clear();
    this.renderer.dispose();
    const canvas = this.renderer.domElement;
    if (canvas && canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }

  private getPluginContext(): ModelPreviewContext {
    return {
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
      primaryGroup: this.primaryGroup,
      getActiveInstance: () => this.activeInstance,
      getPrimaryBounds: () => {
        if (!this.activeInstance) {
          return null;
        }
        this.activeInstance.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(this.activeInstance.root);
        return box.isEmpty() ? null : box;
      },
      getAnimationController: () => this.animationController,
    };
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight('#f4efe6', '#2a2c30', 1.25);
    const key = new THREE.DirectionalLight('#fff5de', 1.6);
    key.position.set(4, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const rim = new THREE.DirectionalLight('#8cb3c9', 0.65);
    rim.position.set(-4, 3, -4);
    this.scene.add(hemi, key, rim);
  }

  private createFacingArrow(): THREE.Group {
    const arrow = new THREE.Group();
    arrow.name = 'FacingArrow';
    const mat = new THREE.MeshBasicMaterial({ color: '#48bb78' });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 8), mat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0.015, 0.72);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), mat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.015, 1.05);
    arrow.add(shaft, head);
    return arrow;
  }

  private disposeSceneHelpers(): void {
    const disposeObject = (obj: THREE.Object3D): void => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
          child.geometry.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            mat.dispose();
          }
        }
      });
    };
    disposeObject(this.pedestalGroup);
    disposeObject(this.facingArrow);
    this.gridHelper.geometry.dispose();
    const gridMat = this.gridHelper.material;
    if (Array.isArray(gridMat)) {
      for (const m of gridMat) {
        m.dispose();
      }
    } else {
      gridMat.dispose();
    }
  }

  private syncSnapshotFromController(): void {
    if (!this.animationController) {
      return;
    }
    const state = this.animationController.getState();
    this.updateSnapshot({
      activeClip: state.activeClip,
      isPlaying: state.isPlaying,
      loop: state.loop,
      availableClips: this.animationController.getClipSummaries(),
      metadata: this.snapshot.metadata,
    });
  }

  private updateSnapshot(next: ModelPreviewSnapshot): void {
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener();
    }
  }
}
