// [CAMERA_VIEW: free-orbit]
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { normalizeYaw } from '@average.dev/palisade-shared';
import type {
  CameraMode,
  CameraModeCapabilities,
  CameraModeContext,
  CameraMovementContext,
  CameraTarget,
} from './CameraMode';

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(16, 15, 18);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0.5, 0);

/**
 * Free-orbit inspection camera backed by Three.js OrbitControls.
 * Kept isolated behind the optional 'free-orbit' developer camera mode.
 */
export class FreeOrbitCameraMode implements CameraMode {
  readonly id = 'free-orbit' as const;
  readonly capabilities: CameraModeCapabilities = {
    showCrosshair: false,
    usesPointerLock: false,
    showGroundAimReticle: false,
    aimMode: 'ground-pointer',
    getControlsHint: ({ prefix }) =>
      prefix
        ? `${prefix} · WASD move · Drag to orbit · Scroll zoom · B build`
        : 'WASD move · Drag to orbit · Scroll zoom · B build',
  };

  private ctx: CameraModeContext | null = null;
  private controls: OrbitControls | null = null;
  private inputSuspended = false;
  private buildModeActive = false;

  activate(ctx: CameraModeContext, target: CameraTarget | null): void {
    this.ctx = ctx;
    if (ctx.enableControls !== false && ctx.domElement) {
      const controls = new OrbitControls(ctx.camera, ctx.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI / 2 - 0.05;
      controls.minDistance = 4;
      controls.maxDistance = 58;
      controls.target.copy(DEFAULT_CAMERA_TARGET);
      controls.enabled = !(this.inputSuspended || this.buildModeActive);
      this.controls = controls;
    }
    this.reset(target);
  }

  setInputSuspended(suspended: boolean): void {
    this.inputSuspended = suspended;
    this.syncControlsEnabled();
  }

  setBuildModeActive(active: boolean): void {
    this.buildModeActive = active;
    this.syncControlsEnabled();
  }

  private syncControlsEnabled(): void {
    if (this.controls) {
      this.controls.enabled = !(this.inputSuspended || this.buildModeActive);
    }
  }

  deactivate(): void {
    this.controls?.dispose();
    this.controls = null;
  }

  update(_dtSeconds: number, _target: CameraTarget | null): void {
    this.controls?.update();
  }

  getCameraYaw(): number {
    if (!this.ctx) {
      return 0;
    }
    const target = this.controls?.target ?? DEFAULT_CAMERA_TARGET;
    const dx = this.ctx.camera.position.x - target.x;
    const dz = this.ctx.camera.position.z - target.z;
    if (Math.hypot(dx, dz) < 0.001) {
      return 0;
    }
    return normalizeYaw(Math.atan2(dx, dz));
  }

  getMovementContext(): CameraMovementContext {
    return { cameraYaw: this.getCameraYaw() };
  }

  reset(target: CameraTarget | null): void {
    if (!this.ctx) {
      return;
    }
    const lookTarget = target
      ? new THREE.Vector3(target.x, target.y, target.z)
      : DEFAULT_CAMERA_TARGET;

    this.ctx.camera.position.set(
      lookTarget.x + DEFAULT_CAMERA_POSITION.x,
      DEFAULT_CAMERA_POSITION.y,
      lookTarget.z + DEFAULT_CAMERA_POSITION.z
    );

    if (this.controls) {
      this.controls.target.copy(lookTarget);
      this.controls.update();
    } else {
      this.ctx.camera.lookAt(lookTarget);
    }
  }

  dispose(): void {
    this.deactivate();
    this.ctx = null;
  }
}
