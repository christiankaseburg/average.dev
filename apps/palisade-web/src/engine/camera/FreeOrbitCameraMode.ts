import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { normalizeYaw } from '@average.dev/palisade-shared';
import type {
  CameraControlInput,
  CameraMode,
  CameraModeContext,
  CameraTarget,
} from './CameraMode';

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(16, 15, 18);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0.5, 0);

/**
 * Legacy free-orbit inspection camera backed by Three.js OrbitControls.
 * Kept isolated behind the optional 'free-orbit' camera mode setting.
 */
export class FreeOrbitCameraMode implements CameraMode {
  readonly id = 'free-orbit' as const;

  private ctx: CameraModeContext | null = null;
  private controls: OrbitControls | null = null;

  activate(ctx: CameraModeContext, target: CameraTarget | null): void {
    this.ctx = ctx;
    if (ctx.domElement) {
      const controls = new OrbitControls(ctx.camera, ctx.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI / 2 - 0.05;
      controls.minDistance = 4;
      controls.maxDistance = 58;
      controls.target.copy(DEFAULT_CAMERA_TARGET);
      this.controls = controls;
    }
    this.reset(target);
  }

  deactivate(): void {
    this.controls?.dispose();
    this.controls = null;
  }

  update(_dtSeconds: number, _target: CameraTarget | null, _input: CameraControlInput): void {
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
