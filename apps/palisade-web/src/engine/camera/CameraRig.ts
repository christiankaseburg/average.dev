import type * as THREE from 'three';
import type {
  CameraMode,
  CameraModeCapabilities,
  CameraModeContext,
  CameraModeId,
  CameraMovementContext,
  CameraTarget,
} from './CameraMode';
import { FreeOrbitCameraMode } from './FreeOrbitCameraMode';
import { ThirdPersonCameraMode } from './ThirdPersonCameraMode';
import { ThreeQuarterCameraMode } from './ThreeQuarterCameraMode';

export interface CameraRigContext {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement | null;
}

export interface CameraRigOptions {
  context: CameraRigContext;
  initialMode?: CameraModeId;
  initialTarget?: CameraTarget | null;
  enableControls?: boolean;
  modes?: CameraMode[];
  onPointerLockChange?: (locked: boolean) => void;
}

/**
 * Coordinates decoupled CameraMode implementations without owning mode-specific DOM listeners.
 * Each mode attaches and disposes its own input adapter during activate() / deactivate().
 */
export class CameraRig {
  private readonly modeContext: CameraModeContext;
  private readonly modes = new Map<CameraModeId, CameraMode>();
  private activeMode: CameraMode;
  private inputSuspended = false;
  private buildModeActive = false;
  private shakeTrauma = 0;
  private shakeElapsed = 0;
  private disposed = false;

  constructor(options: CameraRigOptions) {
    this.modeContext = {
      camera: options.context.camera,
      domElement: options.context.domElement,
      enableControls: options.enableControls !== false,
      onPointerLockChange: options.onPointerLockChange,
    };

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
    this.activeMode.setInputSuspended?.(this.inputSuspended);
    this.activeMode.setBuildModeActive?.(this.buildModeActive);
    this.activeMode.activate(this.modeContext, options.initialTarget ?? null);
  }

  getModeId(): CameraModeId {
    return this.activeMode.id;
  }

  getCapabilities(): CameraModeCapabilities {
    return this.activeMode.capabilities;
  }

  setMode(modeId: CameraModeId, target: CameraTarget | null = null): void {
    if (this.disposed || this.activeMode.id === modeId) {
      return;
    }
    const next = this.modes.get(modeId);
    if (!next) {
      throw new Error(`CameraMode "${modeId}" is not registered`);
    }

    this.activeMode.deactivate?.();
    this.activeMode = next;
    this.activeMode.setInputSuspended?.(this.inputSuspended);
    this.activeMode.setBuildModeActive?.(this.buildModeActive);
    this.activeMode.activate(this.modeContext, target);
  }

  getCameraYaw(): number {
    return this.activeMode.getCameraYaw();
  }

  getAimPitch(): number {
    return this.activeMode.getAimPitch?.() ?? 0;
  }

  getMovementContext(): CameraMovementContext {
    return this.activeMode.getMovementContext();
  }

  isPointerLocked(): boolean {
    return this.activeMode.isPointerLocked?.() ?? false;
  }

  exitPointerLock(): void {
    this.activeMode.exitPointerLock?.();
  }

  setInputSuspended(suspended: boolean): void {
    this.inputSuspended = suspended;
    if (!this.disposed) {
      this.activeMode.setInputSuspended?.(suspended);
    }
  }

  setBuildModeActive(active: boolean): void {
    this.buildModeActive = active;
    if (!this.disposed) {
      this.activeMode.setBuildModeActive?.(active);
    }
  }

  addShakeImpulse(trauma: number): void {
    if (this.disposed || !Number.isFinite(trauma) || trauma <= 0) {
      return;
    }
    this.shakeTrauma = Math.min(1, this.shakeTrauma + trauma);
  }

  getShakeTrauma(): number {
    return this.shakeTrauma;
  }

  update(dtSeconds: number, target: CameraTarget | null): void {
    if (this.disposed) {
      return;
    }
    this.activeMode.update(dtSeconds, target);
    if (this.shakeTrauma > 0.001 && dtSeconds > 0) {
      this.shakeElapsed += dtSeconds;
      const amp = this.shakeTrauma * this.shakeTrauma * 0.28;
      const offsetX = Math.sin(this.shakeElapsed * 47.0) * amp;
      const offsetY = Math.cos(this.shakeElapsed * 53.0) * amp * 0.72;
      const offsetZ = Math.sin(this.shakeElapsed * 39.0 + 1.3) * amp * 0.55;
      this.modeContext.camera.position.x += offsetX;
      this.modeContext.camera.position.y += offsetY;
      this.modeContext.camera.position.z += offsetZ;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dtSeconds * 2.6);
    } else if (this.shakeTrauma <= 0.001) {
      this.shakeTrauma = 0;
    }
  }

  reset(target: CameraTarget | null): void {
    if (this.disposed) {
      return;
    }
    this.activeMode.reset(target);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.activeMode.deactivate?.();
    for (const mode of this.modes.values()) {
      mode.dispose?.();
    }
    this.modes.clear();
  }
}
