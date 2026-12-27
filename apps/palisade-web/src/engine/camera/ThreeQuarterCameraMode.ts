import { normalizeYaw } from '@average.dev/palisade-shared';
import type {
  CameraControlInput,
  CameraMode,
  CameraModeContext,
  CameraTarget,
} from './CameraMode';

const DEFAULT_YAW = Math.PI / 4;
const DEFAULT_PITCH = 0.86;
const MIN_PITCH = 0.44;
const MAX_PITCH = 1.31;
const DEFAULT_DISTANCE = 18;
const MIN_DISTANCE = 7;
const MAX_DISTANCE = 34;
const FOCUS_Y_OFFSET = 0.35;

const ARROW_YAW_SPEED = 1.9;
const ARROW_PITCH_SPEED = 1.2;
const DRAG_YAW_SENSITIVITY = 0.0065;
const DRAG_PITCH_SENSITIVITY = 0.005;
const WHEEL_ZOOM_SENSITIVITY = 0.014;
const PINCH_ZOOM_SENSITIVITY = 0.04;
const FOLLOW_DAMPING = 10;
const ORBIT_DAMPING = 14;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function dampAngle(current: number, target: number, factor: number): number {
  const diff = normalizeYaw(target - current);
  return current + diff * factor;
}

/**
 * 3/4 perspective follow camera centered on the local player character.
 * Arrow keys orbit/tilt around the player; scroll/pinch zooms in and out.
 */
export class ThreeQuarterCameraMode implements CameraMode {
  readonly id = 'three-quarter' as const;

  private ctx: CameraModeContext | null = null;
  private focusX = 0;
  private focusY = 0.5 + FOCUS_Y_OFFSET;
  private focusZ = 0;

  private currentYaw = DEFAULT_YAW;
  private targetYaw = DEFAULT_YAW;
  private currentPitch = DEFAULT_PITCH;
  private targetPitch = DEFAULT_PITCH;
  private currentDistance = DEFAULT_DISTANCE;
  private targetDistance = DEFAULT_DISTANCE;

  activate(ctx: CameraModeContext, target: CameraTarget | null): void {
    this.ctx = ctx;
    if (target) {
      this.focusX = target.x;
      this.focusY = target.y + FOCUS_Y_OFFSET;
      this.focusZ = target.z;
    }
    this.applyCameraPose();
  }

  update(dtSeconds: number, target: CameraTarget | null, input: CameraControlInput): void {
    if (!this.ctx) {
      return;
    }

    if (input.arrowLeft) {
      this.targetYaw -= ARROW_YAW_SPEED * dtSeconds;
    }
    if (input.arrowRight) {
      this.targetYaw += ARROW_YAW_SPEED * dtSeconds;
    }
    if (input.arrowUp) {
      this.targetPitch = clamp(
        this.targetPitch + ARROW_PITCH_SPEED * dtSeconds,
        MIN_PITCH,
        MAX_PITCH
      );
    }
    if (input.arrowDown) {
      this.targetPitch = clamp(
        this.targetPitch - ARROW_PITCH_SPEED * dtSeconds,
        MIN_PITCH,
        MAX_PITCH
      );
    }

    if (input.dragDeltaX !== 0) {
      this.targetYaw -= input.dragDeltaX * DRAG_YAW_SENSITIVITY;
    }
    if (input.dragDeltaY !== 0) {
      this.targetPitch = clamp(
        this.targetPitch + input.dragDeltaY * DRAG_PITCH_SENSITIVITY,
        MIN_PITCH,
        MAX_PITCH
      );
    }

    if (input.wheelDeltaY !== 0) {
      this.targetDistance = clamp(
        this.targetDistance + input.wheelDeltaY * WHEEL_ZOOM_SENSITIVITY,
        MIN_DISTANCE,
        MAX_DISTANCE
      );
    }
    if (input.pinchDelta !== 0) {
      this.targetDistance = clamp(
        this.targetDistance - input.pinchDelta * PINCH_ZOOM_SENSITIVITY,
        MIN_DISTANCE,
        MAX_DISTANCE
      );
    }

    const followAlpha = dtSeconds > 0 ? 1 - Math.exp(-FOLLOW_DAMPING * dtSeconds) : 1;
    const orbitAlpha = dtSeconds > 0 ? 1 - Math.exp(-ORBIT_DAMPING * dtSeconds) : 1;

    if (target) {
      this.focusX += (target.x - this.focusX) * followAlpha;
      this.focusY += (target.y + FOCUS_Y_OFFSET - this.focusY) * followAlpha;
      this.focusZ += (target.z - this.focusZ) * followAlpha;
    }

    this.currentYaw = dampAngle(this.currentYaw, this.targetYaw, orbitAlpha);
    this.currentPitch += (this.targetPitch - this.currentPitch) * orbitAlpha;
    this.currentDistance += (this.targetDistance - this.currentDistance) * orbitAlpha;

    this.applyCameraPose();
  }

  getCameraYaw(): number {
    return normalizeYaw(this.currentYaw);
  }

  reset(target: CameraTarget | null): void {
    this.targetYaw = DEFAULT_YAW;
    this.currentYaw = DEFAULT_YAW;
    this.targetPitch = DEFAULT_PITCH;
    this.currentPitch = DEFAULT_PITCH;
    this.targetDistance = DEFAULT_DISTANCE;
    this.currentDistance = DEFAULT_DISTANCE;

    if (target) {
      this.focusX = target.x;
      this.focusY = target.y + FOCUS_Y_OFFSET;
      this.focusZ = target.z;
    } else {
      this.focusX = 0;
      this.focusY = 0.5 + FOCUS_Y_OFFSET;
      this.focusZ = 0;
    }

    this.applyCameraPose();
  }

  private applyCameraPose(): void {
    if (!this.ctx) {
      return;
    }

    const horiz = this.currentDistance * Math.cos(this.currentPitch);
    const camX = this.focusX + Math.sin(this.currentYaw) * horiz;
    const camY = this.focusY + Math.sin(this.currentPitch) * this.currentDistance;
    const camZ = this.focusZ + Math.cos(this.currentYaw) * horiz;

    this.ctx.camera.position.set(camX, camY, camZ);
    this.ctx.camera.lookAt(this.focusX, this.focusY, this.focusZ);
  }
}
