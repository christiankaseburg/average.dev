import * as THREE from 'three';
import { normalizeYaw, type Vec3 } from '@average.dev/palisade-shared';
import type { CameraRig } from '../camera/CameraRig';
import type { AimReticleState, RenderPlayerCharacter } from './SceneLayer';

interface CachedCanvasRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface AimResult {
  aimYaw: number;
  aimPitch: number;
  aimPoint: Vec3 | null;
}

/**
 * Owns pointer-to-ground raycasting, cached canvas bounds (eliminating per-frame
 * `getBoundingClientRect()` forced layout reflows), and ground aim reticle state.
 */
export class AimController {
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ndcScratch = new THREE.Vector2();
  private readonly hitScratch = new THREE.Vector3();
  private readonly reticleState: AimReticleState = {
    visible: false,
    x: 0,
    y: 0.03,
    z: 0,
  };
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canvas: HTMLCanvasElement | null;
  private cachedRect: CachedCanvasRect | null = null;
  private lastPointerClientPos: { x: number; y: number } | null = null;
  private lastAimPoint: Vec3 | null = null;
  private disposed = false;
  private readonly handleInvalidateRect: () => void;
  private readonly handlePointerMove: (event: PointerEvent) => void;
  private readonly handlePointerLeave: () => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    canvas: HTMLCanvasElement | null,
    private readonly onPointerAimUpdate?: () => void
  ) {
    this.camera = camera;
    this.canvas = canvas;

    this.handleInvalidateRect = () => {
      this.cachedRect = null;
    };
    this.handlePointerMove = (event: PointerEvent) => {
      this.lastPointerClientPos = { x: event.clientX, y: event.clientY };
      this.onPointerAimUpdate?.();
    };
    this.handlePointerLeave = () => {
      this.reticleState.visible = false;
    };

    canvas?.addEventListener?.('pointermove', this.handlePointerMove);
    canvas?.addEventListener?.('pointerdown', this.handlePointerMove);
    canvas?.addEventListener?.('pointerleave', this.handlePointerLeave);

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleInvalidateRect, { passive: true });
      window.addEventListener('scroll', this.handleInvalidateRect, { passive: true });
    }
  }

  getRaycaster(): THREE.Raycaster {
    return this.raycaster;
  }

  getReticleState(): Readonly<AimReticleState> {
    return this.reticleState;
  }

  hideReticle(): void {
    this.reticleState.visible = false;
  }

  invalidateRect(): void {
    this.cachedRect = null;
  }

  setRaycasterFromClientPoint(clientX: number, clientY: number): boolean {
    if (this.disposed || !this.canvas) {
      return false;
    }
    const rect = this.getCanvasRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return false;
    }
    this.ndcScratch.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndcScratch, this.camera);
    return true;
  }

  screenToGroundPoint(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    if (!this.setRaycasterFromClientPoint(clientX, clientY)) {
      return null;
    }
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, this.hitScratch)) {
      return null;
    }
    return { x: this.hitScratch.x, z: this.hitScratch.z };
  }

  computeAim(
    cameraRig: CameraRig,
    localPlayer: RenderPlayerCharacter | undefined,
    clientX?: number,
    clientY?: number
  ): AimResult {
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      this.lastPointerClientPos = { x: clientX, y: clientY };
    }
    if (cameraRig.getCapabilities().aimMode === 'crosshair') {
      const ctx = cameraRig.getMovementContext();
      return {
        aimYaw: ctx.facingYawOverride ?? normalizeYaw(ctx.cameraYaw + Math.PI),
        aimPitch: cameraRig.getAimPitch(),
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

    if (!localPlayer || !aimPoint) {
      return {
        aimYaw: localPlayer?.rotationY ?? 0,
        aimPitch: 0,
        aimPoint,
      };
    }

    const dx = aimPoint.x - localPlayer.x;
    const dz = aimPoint.z - localPlayer.z;
    if (Math.hypot(dx, dz) < 0.05) {
      return {
        aimYaw: localPlayer.rotationY ?? 0,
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

  computeCurrentAim(
    cameraRig: CameraRig,
    localPlayer: RenderPlayerCharacter | undefined
  ): AimResult {
    return this.computeAim(
      cameraRig,
      localPlayer,
      this.lastPointerClientPos?.x,
      this.lastPointerClientPos?.y
    );
  }

  updateReticle(cameraRig: CameraRig, suppressed: boolean): void {
    if (
      suppressed ||
      !cameraRig.getCapabilities().showGroundAimReticle ||
      !this.lastPointerClientPos
    ) {
      this.reticleState.visible = false;
      return;
    }
    const ground = this.screenToGroundPoint(
      this.lastPointerClientPos.x,
      this.lastPointerClientPos.y
    );
    if (!ground) {
      this.reticleState.visible = false;
      return;
    }
    this.lastAimPoint = { x: ground.x, y: 0.03, z: ground.z };
    this.reticleState.x = ground.x;
    this.reticleState.y = 0.03;
    this.reticleState.z = ground.z;
    this.reticleState.visible = true;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.cachedRect = null;
    this.canvas?.removeEventListener?.('pointermove', this.handlePointerMove);
    this.canvas?.removeEventListener?.('pointerdown', this.handlePointerMove);
    this.canvas?.removeEventListener?.('pointerleave', this.handlePointerLeave);
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleInvalidateRect);
      window.removeEventListener('scroll', this.handleInvalidateRect);
    }
  }

  private getCanvasRect(): CachedCanvasRect | null {
    if (this.cachedRect) {
      return this.cachedRect;
    }
    if (!this.canvas) {
      return null;
    }
    const rect = this.canvas.getBoundingClientRect();
    this.cachedRect = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
    return this.cachedRect;
  }
}
