import type {
  CameraControlInput,
  CameraMode,
  CameraModeContext,
  CameraModeId,
  CameraTarget,
} from './CameraMode';
import { FreeOrbitCameraMode } from './FreeOrbitCameraMode';
import { ThirdPersonCameraMode } from './ThirdPersonCameraMode';
import { ThreeQuarterCameraMode } from './ThreeQuarterCameraMode';

export interface CameraRigOptions {
  context: CameraModeContext;
  initialMode?: CameraModeId;
  initialTarget?: CameraTarget | null;
  enableControls?: boolean;
  modes?: CameraMode[];
  onPointerLockChange?: (locked: boolean) => void;
}

const MAX_POINTER_DELTA = 350;

function clampPointerDelta(value: number): number {
  return Math.max(-MAX_POINTER_DELTA, Math.min(MAX_POINTER_DELTA, value));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Coordinates decoupled CameraMode implementations and owns shared DOM input listeners
 * (arrow keys, mouse wheel, pointer drag, two-finger pinch zoom, and Pointer Lock mouse look).
 */
export class CameraRig {
  private readonly ctx: CameraModeContext;
  private readonly enableControls: boolean;
  private readonly modes = new Map<CameraModeId, CameraMode>();
  private readonly onPointerLockChange: ((locked: boolean) => void) | undefined;
  private activeMode: CameraMode;

  private arrowLeft = false;
  private arrowRight = false;
  private arrowUp = false;
  private arrowDown = false;
  private wheelDeltaY = 0;
  private dragDeltaX = 0;
  private dragDeltaY = 0;
  private pinchDelta = 0;
  private pointerLookDeltaX = 0;
  private pointerLookDeltaY = 0;
  private pointerLocked = false;

  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDistance: number | null = null;
  private cleanupListeners: (() => void) | null = null;
  private disposed = false;

  constructor(options: CameraRigOptions) {
    this.ctx = options.context;
    this.enableControls = options.enableControls !== false;
    this.onPointerLockChange = options.onPointerLockChange;

    const registeredModes = options.modes ?? [
      new ThreeQuarterCameraMode(),
      new ThirdPersonCameraMode(),
      new FreeOrbitCameraMode(),
    ];
    for (const mode of registeredModes) {
      this.modes.set(mode.id, mode);
    }

    const initialId = options.initialMode ?? 'three-quarter';
    const initial = this.modes.get(initialId) ?? registeredModes[0];
    if (!initial) {
      throw new Error('CameraRig requires at least one CameraMode');
    }

    this.activeMode = initial;
    this.activeMode.activate(this.ctx, options.initialTarget ?? null);

    if (this.enableControls && this.ctx.domElement && typeof window !== 'undefined') {
      this.attachListeners(this.ctx.domElement);
      if (this.activeMode.usesPointerLock) {
        this.requestPointerLock();
      }
    }
  }

  getModeId(): CameraModeId {
    return this.activeMode.id;
  }

  setMode(modeId: CameraModeId, target: CameraTarget | null = null): void {
    if (this.disposed || this.activeMode.id === modeId) {
      return;
    }
    const next = this.modes.get(modeId);
    if (!next) {
      throw new Error(`CameraMode "${modeId}" is not registered`);
    }

    const wasPointerLockedMode = Boolean(this.activeMode.usesPointerLock);
    this.activeMode.deactivate?.();
    this.clearHeldInputs();

    this.activeMode = next;
    this.activeMode.activate(this.ctx, target);

    if (!this.enableControls) {
      return;
    }
    if (this.activeMode.usesPointerLock) {
      this.requestPointerLock();
    } else if (wasPointerLockedMode) {
      this.exitPointerLock();
    }
  }

  getCameraYaw(): number {
    return this.activeMode.getCameraYaw();
  }

  getAimRotationY(): number | undefined {
    return this.activeMode.getAimRotationY?.();
  }

  isPointerLocked(): boolean {
    if (typeof document !== 'undefined' && this.ctx.domElement) {
      return document.pointerLockElement === this.ctx.domElement;
    }
    return this.pointerLocked;
  }

  requestPointerLock(): void {
    if (this.disposed || !this.activeMode.usesPointerLock || !this.ctx.domElement) {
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
    if (typeof document === 'undefined' || !this.ctx.domElement) {
      return;
    }
    if (document.pointerLockElement === this.ctx.domElement) {
      document.exitPointerLock?.();
    }
  }

  update(dtSeconds: number, target: CameraTarget | null): void {
    if (this.disposed) {
      return;
    }
    const input: CameraControlInput = {
      arrowLeft: this.arrowLeft,
      arrowRight: this.arrowRight,
      arrowUp: this.arrowUp,
      arrowDown: this.arrowDown,
      wheelDeltaY: this.wheelDeltaY,
      dragDeltaX: this.dragDeltaX,
      dragDeltaY: this.dragDeltaY,
      pinchDelta: this.pinchDelta,
      pointerLookDeltaX: this.pointerLookDeltaX,
      pointerLookDeltaY: this.pointerLookDeltaY,
    };
    this.resetDeltas();
    this.activeMode.update(dtSeconds, target, input);
  }

  reset(target: CameraTarget | null): void {
    if (this.disposed) {
      return;
    }
    this.resetDeltas();
    this.activeMode.reset(target);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.exitPointerLock();
    this.cleanupListeners?.();
    this.cleanupListeners = null;
    this.activeMode.deactivate?.();
    for (const mode of this.modes.values()) {
      mode.dispose?.();
    }
    this.modes.clear();
  }

  private resetDeltas(): void {
    this.wheelDeltaY = 0;
    this.dragDeltaX = 0;
    this.dragDeltaY = 0;
    this.pinchDelta = 0;
    this.pointerLookDeltaX = 0;
    this.pointerLookDeltaY = 0;
  }

  private clearHeldInputs(): void {
    this.arrowLeft = false;
    this.arrowRight = false;
    this.arrowUp = false;
    this.arrowDown = false;
    this.activePointers.clear();
    this.lastPinchDistance = null;
    this.resetDeltas();
  }

  private getPinchDistance(): number | null {
    if (this.activePointers.size !== 2) {
      return null;
    }
    const [a, b] = Array.from(this.activePointers.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private usesManualOrbitControls(): boolean {
    return this.activeMode.id !== 'free-orbit' && !this.activeMode.usesPointerLock;
  }

  private attachListeners(domElement: HTMLElement): void {
    const onPointerLockChange = (): void => {
      const locked =
        typeof document !== 'undefined' && document.pointerLockElement === domElement;
      this.pointerLocked = locked;
      this.resetDeltas();
      this.onPointerLockChange?.(locked);
    };

    const onMouseMove = (event: MouseEvent): void => {
      if (!this.activeMode.usesPointerLock || !this.isPointerLocked()) {
        return;
      }
      this.pointerLookDeltaX += clampPointerDelta(event.movementX);
      this.pointerLookDeltaY += clampPointerDelta(event.movementY);
    };

    const onCanvasClick = (): void => {
      if (this.activeMode.usesPointerLock && !this.isPointerLocked()) {
        this.requestPointerLock();
      }
    };

    const handleKey = (event: KeyboardEvent, pressed: boolean): void => {
      if (!this.usesManualOrbitControls() || isEditableTarget(event.target)) {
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
      if (!this.usesManualOrbitControls()) {
        return;
      }
      event.preventDefault();
      this.wheelDeltaY += event.deltaY;
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (!this.usesManualOrbitControls()) {
        return;
      }
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.lastPinchDistance = this.getPinchDistance();
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!this.usesManualOrbitControls()) {
        return;
      }
      const prev = this.activePointers.get(event.pointerId);
      if (!prev) {
        return;
      }
      const dx = event.clientX - prev.x;
      const dy = event.clientY - prev.y;
      prev.x = event.clientX;
      prev.y = event.clientY;

      if (this.activePointers.size === 1) {
        this.dragDeltaX += dx;
        this.dragDeltaY += dy;
        return;
      }

      const nextPinch = this.getPinchDistance();
      if (nextPinch !== null && this.lastPinchDistance !== null) {
        this.pinchDelta += nextPinch - this.lastPinchDistance;
      }
      this.lastPinchDistance = nextPinch;
    };

    const onPointerUp = (event: PointerEvent): void => {
      this.activePointers.delete(event.pointerId);
      this.lastPinchDistance = this.getPinchDistance();
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onMouseMove);
    domElement.addEventListener('click', onCanvasClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    domElement.addEventListener('wheel', onWheel, { passive: false });
    domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    this.cleanupListeners = () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      domElement.removeEventListener('click', onCanvasClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      domElement.removeEventListener('wheel', onWheel);
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }
}
