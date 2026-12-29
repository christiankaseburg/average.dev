// [CAMERA_VIEW: third-person]
import { normalizeYaw } from '@average.dev/palisade-shared';
import type {
  CameraMode,
  CameraModeCapabilities,
  CameraModeContext,
  CameraMovementContext,
  CameraTarget,
} from './CameraMode';
import { clamp } from '../utils/threeUtils';
import { clampPointerDelta } from './cameraDomUtils';

export interface ThirdPersonLookInput {
  pointerLookDeltaX: number;
  pointerLookDeltaY: number;
}

const DEFAULT_DISTANCE = 4.6;
const SHOULDER_RIGHT_OFFSET = 0.72;
const FOCUS_HEIGHT = 1.15;
const DEFAULT_PITCH = 0.18;
const MIN_PITCH = -0.35;
const MAX_PITCH = 1.15;
const MIN_GROUND_Y = 0.35;

const OTS_LOOK_YAW_SENSITIVITY = 0.0024;
const OTS_LOOK_PITCH_SENSITIVITY = 0.0022;
const FOLLOW_DAMPING = 18;
const LOOK_AHEAD_DISTANCE = 20;

/**
 * Over-the-shoulder third-person shooter camera.
 * Owns its Pointer Lock and mouse-delta DOM listeners exclusively.
 */
export class ThirdPersonCameraMode implements CameraMode {
  readonly id = 'third-person' as const;
  readonly capabilities: CameraModeCapabilities = {
    showCrosshair: true,
    usesPointerLock: true,
    showGroundAimReticle: false,
    aimMode: 'crosshair',
    getControlsHint: ({ isPointerLocked, prefix }) => {
      const body = isPointerLocked
        ? 'Mouse to look · WASD strafe · Click attack · B build · Esc unlock'
        : 'Click viewport to lock mouse · WASD strafe · B build';
      return prefix ? `${prefix} · ${body}` : body;
    },
  };

  private ctx: CameraModeContext | null = null;
  private focusX = 0;
  private focusY = 0.5 + FOCUS_HEIGHT;
  private focusZ = 0;

  private yaw = Math.PI;
  private pitch = DEFAULT_PITCH;

  private pointerLookDeltaX = 0;
  private pointerLookDeltaY = 0;
  private pointerLocked = false;
  private inputSuspended = false;
  private buildModeActive = false;
  private cleanupListeners: (() => void) | null = null;

  activate(ctx: CameraModeContext, target: CameraTarget | null): void {
    this.ctx = ctx;
    this.reset(target);

    if (ctx.enableControls !== false && ctx.domElement && typeof window !== 'undefined') {
      this.attachListeners(ctx.domElement);
      if (!this.isLookBlocked()) {
        this.requestPointerLock();
      }
    }
  }

  deactivate(): void {
    const wasLocked = this.isPointerLocked();
    this.cleanupListeners?.();
    this.cleanupListeners = null;
    this.resetDeltas();

    if (wasLocked) {
      this.exitPointerLock();
      this.pointerLocked = false;
      this.ctx?.onPointerLockChange?.(false);
    }
  }

  update(
    dtSeconds: number,
    target: CameraTarget | null,
    inputOverride?: Partial<ThirdPersonLookInput>
  ): void {
    if (!this.ctx) {
      return;
    }

    const input = this.consumeInput(inputOverride);

    if (input.pointerLookDeltaX !== 0) {
      // Unclamped 360° yaw rotation driven directly by mouse delta
      this.yaw -= input.pointerLookDeltaX * OTS_LOOK_YAW_SENSITIVITY;
    }
    if (input.pointerLookDeltaY !== 0) {
      // Clamped pitch to prevent flipping over or under the player
      this.pitch = clamp(
        this.pitch + input.pointerLookDeltaY * OTS_LOOK_PITCH_SENSITIVITY,
        MIN_PITCH,
        MAX_PITCH
      );
    }

    const followAlpha = dtSeconds > 0 ? 1 - Math.exp(-FOLLOW_DAMPING * dtSeconds) : 1;

    if (target) {
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const desiredX = target.x + rightX * SHOULDER_RIGHT_OFFSET;
      const desiredY = target.y + FOCUS_HEIGHT;
      const desiredZ = target.z + rightZ * SHOULDER_RIGHT_OFFSET;

      this.focusX += (desiredX - this.focusX) * followAlpha;
      this.focusY += (desiredY - this.focusY) * followAlpha;
      this.focusZ += (desiredZ - this.focusZ) * followAlpha;
    }

    this.applyCameraPose();
  }

  getCameraYaw(): number {
    return normalizeYaw(this.yaw);
  }

  getAimPitch(): number {
    // Positive pitch in OTS orbits camera below looking upward; align projectile aim vertically.
    return -this.pitch;
  }

  getAimRotationY(): number {
    // Camera looks along (-sin(yaw), -cos(yaw)); player +Z visor faces (sin(rotY), cos(rotY)).
    return normalizeYaw(this.yaw + Math.PI);
  }

  getMovementContext(): CameraMovementContext {
    return {
      cameraYaw: this.getCameraYaw(),
      facingYawOverride: this.getAimRotationY(),
    };
  }

  setInputSuspended(suspended: boolean): void {
    this.inputSuspended = suspended;
    if (this.isLookBlocked()) {
      this.resetDeltas();
      this.exitPointerLock();
    }
  }

  setBuildModeActive(active: boolean): void {
    this.buildModeActive = active;
    if (this.isLookBlocked()) {
      this.resetDeltas();
      this.exitPointerLock();
    }
  }

  private isLookBlocked(): boolean {
    return this.inputSuspended || this.buildModeActive;
  }

  isPointerLocked(): boolean {
    if (typeof document !== 'undefined' && this.ctx?.domElement) {
      return document.pointerLockElement === this.ctx.domElement;
    }
    return this.pointerLocked;
  }

  requestPointerLock(): void {
    if (this.isLookBlocked() || !this.ctx?.domElement) {
      return;
    }
    const dom = this.ctx.domElement;
    if (typeof dom.requestPointerLock !== 'function') {
      return;
    }
    try {
      const result: unknown = dom.requestPointerLock();
      if (
        result !== null &&
        typeof result === 'object' &&
        'catch' in result &&
        typeof (result as Promise<void>).catch === 'function'
      ) {
        void (result as Promise<void>).catch(() => {
          // User gesture or browser policy may decline pointer lock; canvas click can retry.
        });
      }
    } catch {
      // Ignore synchronous rejection in restricted environments.
    }
  }

  exitPointerLock(): void {
    if (typeof document === 'undefined' || !this.ctx?.domElement) {
      return;
    }
    if (document.pointerLockElement === this.ctx.domElement) {
      document.exitPointerLock?.();
    }
  }

  reset(target: CameraTarget | null): void {
    this.yaw = target ? normalizeYaw(target.rotationY + Math.PI) : Math.PI;
    this.pitch = DEFAULT_PITCH;
    this.resetDeltas();

    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    if (target) {
      this.focusX = target.x + rightX * SHOULDER_RIGHT_OFFSET;
      this.focusY = target.y + FOCUS_HEIGHT;
      this.focusZ = target.z + rightZ * SHOULDER_RIGHT_OFFSET;
    } else {
      this.focusX = rightX * SHOULDER_RIGHT_OFFSET;
      this.focusY = 0.5 + FOCUS_HEIGHT;
      this.focusZ = rightZ * SHOULDER_RIGHT_OFFSET;
    }

    this.applyCameraPose();
  }

  dispose(): void {
    this.deactivate();
    this.ctx = null;
  }

  private consumeInput(override?: Partial<ThirdPersonLookInput>): ThirdPersonLookInput {
    if (override) {
      return {
        pointerLookDeltaX: override.pointerLookDeltaX ?? 0,
        pointerLookDeltaY: override.pointerLookDeltaY ?? 0,
      };
    }

    const snapshot: ThirdPersonLookInput = {
      pointerLookDeltaX: this.pointerLookDeltaX,
      pointerLookDeltaY: this.pointerLookDeltaY,
    };
    this.resetDeltas();
    return snapshot;
  }

  private resetDeltas(): void {
    this.pointerLookDeltaX = 0;
    this.pointerLookDeltaY = 0;
  }

  private attachListeners(domElement: HTMLElement): void {
    const onPointerLockChange = (): void => {
      const locked =
        typeof document !== 'undefined' && document.pointerLockElement === domElement;
      this.pointerLocked = locked;
      this.resetDeltas();
      this.ctx?.onPointerLockChange?.(locked);
    };

    const onMouseMove = (event: MouseEvent): void => {
      if (this.isLookBlocked() || !this.isPointerLocked()) {
        return;
      }
      this.pointerLookDeltaX += clampPointerDelta(event.movementX);
      this.pointerLookDeltaY += clampPointerDelta(event.movementY);
    };

    const onCanvasClick = (): void => {
      if (!this.isLookBlocked() && !this.isPointerLocked()) {
        this.requestPointerLock();
      }
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onMouseMove);
    domElement.addEventListener('click', onCanvasClick);

    this.cleanupListeners = () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      domElement.removeEventListener('click', onCanvasClick);
    };
  }

  private applyCameraPose(): void {
    if (!this.ctx) {
      return;
    }

    const cosPitch = Math.cos(this.pitch);
    const sinPitch = Math.sin(this.pitch);
    const sinYaw = Math.sin(this.yaw);
    const cosYaw = Math.cos(this.yaw);

    const camX = this.focusX + sinYaw * cosPitch * DEFAULT_DISTANCE;
    const camY = Math.max(MIN_GROUND_Y, this.focusY + sinPitch * DEFAULT_DISTANCE);
    const camZ = this.focusZ + cosYaw * cosPitch * DEFAULT_DISTANCE;

    const lookX = camX - sinYaw * cosPitch * LOOK_AHEAD_DISTANCE;
    const lookY = camY - sinPitch * LOOK_AHEAD_DISTANCE;
    const lookZ = camZ - cosYaw * cosPitch * LOOK_AHEAD_DISTANCE;

    this.ctx.camera.position.set(camX, camY, camZ);
    this.ctx.camera.lookAt(lookX, lookY, lookZ);
  }
}
