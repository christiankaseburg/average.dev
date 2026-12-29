// [CAMERA_VIEW: three-quarter]
import { normalizeYaw } from '@average.dev/palisade-shared';
import type {
  CameraMode,
  CameraModeCapabilities,
  CameraModeContext,
  CameraMovementContext,
  CameraTarget,
} from './CameraMode';
import { clamp, dampAngle } from '../utils/threeUtils';
import { isEditableTarget } from './cameraDomUtils';

export interface ThreeQuarterControlInput {
  arrowLeft: boolean;
  arrowRight: boolean;
  arrowUp: boolean;
  arrowDown: boolean;
  wheelDeltaY: number;
  dragDeltaX: number;
  dragDeltaY: number;
  pinchDelta: number;
}

const DEFAULT_YAW = Math.PI / 4;
const DEFAULT_PITCH = 0.86;
const MIN_PITCH = 0.44;
const MAX_PITCH = 1.31;
const DEFAULT_DISTANCE = 18;
const MIN_DISTANCE = 7;
const MAX_DISTANCE = 42;
const FOCUS_Y_OFFSET = 0.35;

const ARROW_YAW_SPEED = 1.9;
const ARROW_PITCH_SPEED = 1.2;
const DRAG_YAW_SENSITIVITY = 0.0065;
const DRAG_PITCH_SENSITIVITY = 0.005;
const WHEEL_ZOOM_SENSITIVITY = 0.014;
const PINCH_ZOOM_SENSITIVITY = 0.055;
const FOLLOW_DAMPING = 10;
const ORBIT_DAMPING = 14;

/**
 * 3/4 perspective follow camera centered on the local player character.
 * - Desktop: hold middle mouse (`button === 1`, autoscroll suppressed) or right mouse
 *   (`button === 2`) + move cursor to orbit, Arrows to orbit, wheel to zoom.
 *   Left-click is strictly reserved for hold-to-attack.
 * - Mobile touch: single-finger tap/hold is reserved for canvas attack/aiming;
 *   two-finger pinch zooms and two-finger midpoint drag orbits the camera.
 */
export class ThreeQuarterCameraMode implements CameraMode {
  readonly id = 'three-quarter' as const;
  readonly capabilities: CameraModeCapabilities = {
    showCrosshair: false,
    usesPointerLock: false,
    showGroundAimReticle: true,
    aimMode: 'ground-pointer',
    getControlsHint: ({ prefix }) =>
      prefix
        ? `${prefix} · WASD move · Space jump · Click attack · Middle-drag / Arrows camera · Scroll zoom · B build`
        : 'WASD move · Space jump · Click attack · Middle-drag / Arrows camera · Scroll zoom · B build',
  };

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

  private inputSuspended = false;
  private arrowLeft = false;
  private arrowRight = false;
  private arrowUp = false;
  private arrowDown = false;
  private wheelDeltaY = 0;
  private dragDeltaX = 0;
  private dragDeltaY = 0;
  private pinchDelta = 0;
  private readonly activeMousePointers = new Map<number, { x: number; y: number }>();
  private readonly activeTouchPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDistance: number | null = null;
  private lastTouchMidpoint: { x: number; y: number } | null = null;
  private cleanupListeners: (() => void) | null = null;

  activate(ctx: CameraModeContext, target: CameraTarget | null): void {
    this.ctx = ctx;
    if (target) {
      this.focusX = target.x;
      this.focusY = target.y + FOCUS_Y_OFFSET;
      this.focusZ = target.z;
    }
    this.applyCameraPose();

    if (ctx.enableControls !== false && ctx.domElement && typeof window !== 'undefined') {
      this.attachListeners(ctx.domElement);
    }
  }

  deactivate(): void {
    this.cleanupListeners?.();
    this.cleanupListeners = null;
    this.clearHeldInputs();
  }

  setInputSuspended(suspended: boolean): void {
    this.inputSuspended = suspended;
    if (suspended) {
      this.clearHeldInputs();
    }
  }

  setBuildModeActive(_active: boolean): void {
    // Keep 3/4 orbit, zoom, and arrow controls active while placing structures.
  }

  update(
    dtSeconds: number,
    target: CameraTarget | null,
    inputOverride?: Partial<ThreeQuarterControlInput>
  ): void {
    if (!this.ctx) {
      return;
    }

    const input = this.consumeInput(inputOverride);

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

    this.currentYaw =
      dtSeconds > 0
        ? dampAngle(this.currentYaw, this.targetYaw, ORBIT_DAMPING, dtSeconds)
        : this.targetYaw;
    this.currentPitch += (this.targetPitch - this.currentPitch) * orbitAlpha;
    this.currentDistance += (this.targetDistance - this.currentDistance) * orbitAlpha;

    this.applyCameraPose();
  }

  getCameraYaw(): number {
    return normalizeYaw(this.currentYaw);
  }

  getMovementContext(): CameraMovementContext {
    return { cameraYaw: this.getCameraYaw() };
  }

  reset(target: CameraTarget | null): void {
    this.targetYaw = DEFAULT_YAW;
    this.currentYaw = DEFAULT_YAW;
    this.targetPitch = DEFAULT_PITCH;
    this.currentPitch = DEFAULT_PITCH;
    this.targetDistance = DEFAULT_DISTANCE;
    this.currentDistance = DEFAULT_DISTANCE;
    this.resetDeltas();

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

  dispose(): void {
    this.deactivate();
    this.ctx = null;
  }

  private consumeInput(
    override?: Partial<ThreeQuarterControlInput>
  ): ThreeQuarterControlInput {
    if (override) {
      return {
        arrowLeft: override.arrowLeft ?? false,
        arrowRight: override.arrowRight ?? false,
        arrowUp: override.arrowUp ?? false,
        arrowDown: override.arrowDown ?? false,
        wheelDeltaY: override.wheelDeltaY ?? 0,
        dragDeltaX: override.dragDeltaX ?? 0,
        dragDeltaY: override.dragDeltaY ?? 0,
        pinchDelta: override.pinchDelta ?? 0,
      };
    }

    const snapshot: ThreeQuarterControlInput = {
      arrowLeft: this.arrowLeft,
      arrowRight: this.arrowRight,
      arrowUp: this.arrowUp,
      arrowDown: this.arrowDown,
      wheelDeltaY: this.wheelDeltaY,
      dragDeltaX: this.dragDeltaX,
      dragDeltaY: this.dragDeltaY,
      pinchDelta: this.pinchDelta,
    };
    this.resetDeltas();
    return snapshot;
  }

  private resetDeltas(): void {
    this.wheelDeltaY = 0;
    this.dragDeltaX = 0;
    this.dragDeltaY = 0;
    this.pinchDelta = 0;
  }

  private clearHeldInputs(): void {
    this.arrowLeft = false;
    this.arrowRight = false;
    this.arrowUp = false;
    this.arrowDown = false;
    this.activeMousePointers.clear();
    this.activeTouchPointers.clear();
    this.lastPinchDistance = null;
    this.lastTouchMidpoint = null;
    this.resetDeltas();
  }

  private computeTouchMetrics(): {
    distance: number;
    midX: number;
    midY: number;
  } | null {
    if (this.activeTouchPointers.size < 2) {
      return null;
    }
    const [a, b] = Array.from(this.activeTouchPointers.values());
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
  }

  private attachListeners(domElement: HTMLElement): void {
    const handleKey = (event: KeyboardEvent, pressed: boolean): void => {
      if (this.inputSuspended || isEditableTarget(event.target)) {
        return;
      }
      switch (event.code) {
        case 'ArrowLeft':
          event.preventDefault();
          this.arrowLeft = pressed;
          break;
        case 'ArrowRight':
          event.preventDefault();
          this.arrowRight = pressed;
          break;
        case 'ArrowUp':
          event.preventDefault();
          this.arrowUp = pressed;
          break;
        case 'ArrowDown':
          event.preventDefault();
          this.arrowDown = pressed;
          break;
        default:
          break;
      }
    };

    const onKeyDown = (event: KeyboardEvent): void => handleKey(event, true);
    const onKeyUp = (event: KeyboardEvent): void => handleKey(event, false);
    const onBlur = (): void => this.clearHeldInputs();

    const onWheel = (event: WheelEvent): void => {
      if (this.inputSuspended) {
        return;
      }
      event.preventDefault();
      this.wheelDeltaY += event.deltaY;
    };

    const onMouseDown = (event: MouseEvent): void => {
      if (event.button === 1) {
        event.preventDefault();
      }
    };

    const onAuxClick = (event: MouseEvent): void => {
      if (event.button === 1) {
        event.preventDefault();
      }
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (this.inputSuspended) {
        return;
      }
      if (event.pointerType === 'touch') {
        this.activeTouchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const metrics = this.computeTouchMetrics();
        this.lastPinchDistance = metrics?.distance ?? null;
        this.lastTouchMidpoint = metrics ? { x: metrics.midX, y: metrics.midY } : null;
        return;
      }

      // Reserve mouse left-click for hold-to-attack; orbit with middle (1) or right (2) drag.
      if (event.button !== 1 && event.button !== 2) {
        return;
      }
      if (event.button === 1) {
        event.preventDefault();
      }
      try {
        domElement.setPointerCapture?.(event.pointerId);
      } catch {
        // Ignore capture failures in synthetic/test pointer events.
      }
      this.activeMousePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };

    const onContextMenu = (event: MouseEvent): void => {
      event.preventDefault();
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (this.inputSuspended) {
        return;
      }
      if (event.pointerType === 'touch') {
        const touch = this.activeTouchPointers.get(event.pointerId);
        if (!touch) {
          return;
        }
        touch.x = event.clientX;
        touch.y = event.clientY;
        // Single-finger touch is reserved for attack & aiming; require 2+ fingers for zoom/orbit.
        const metrics = this.computeTouchMetrics();
        if (!metrics) {
          return;
        }
        if (this.lastPinchDistance !== null) {
          this.pinchDelta += metrics.distance - this.lastPinchDistance;
        }
        if (this.lastTouchMidpoint !== null) {
          this.dragDeltaX += metrics.midX - this.lastTouchMidpoint.x;
          this.dragDeltaY += metrics.midY - this.lastTouchMidpoint.y;
        }
        this.lastPinchDistance = metrics.distance;
        this.lastTouchMidpoint = { x: metrics.midX, y: metrics.midY };
        return;
      }

      const prev = this.activeMousePointers.get(event.pointerId);
      if (!prev) {
        return;
      }
      this.dragDeltaX += event.clientX - prev.x;
      this.dragDeltaY += event.clientY - prev.y;
      prev.x = event.clientX;
      prev.y = event.clientY;
    };

    const onPointerUp = (event: PointerEvent): void => {
      this.activeMousePointers.delete(event.pointerId);
      if (this.activeTouchPointers.delete(event.pointerId)) {
        const metrics = this.computeTouchMetrics();
        this.lastPinchDistance = metrics?.distance ?? null;
        this.lastTouchMidpoint = metrics ? { x: metrics.midX, y: metrics.midY } : null;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    domElement.addEventListener('wheel', onWheel, { passive: false });
    domElement.addEventListener('mousedown', onMouseDown);
    domElement.addEventListener('auxclick', onAuxClick);
    domElement.addEventListener('pointerdown', onPointerDown);
    domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      domElement.removeEventListener('wheel', onWheel);
      domElement.removeEventListener('mousedown', onMouseDown);
      domElement.removeEventListener('auxclick', onAuxClick);
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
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
