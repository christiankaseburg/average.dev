import type * as THREE from 'three';

export type CameraModeId = 'three-quarter' | 'third-person' | 'free-orbit';

export interface CameraModeOption {
  id: CameraModeId;
  label: string;
  shortLabel: string;
}

export const CAMERA_MODE_OPTIONS: readonly CameraModeOption[] = [
  // [CAMERA_VIEW: three-quarter]
  { id: 'three-quarter', label: '3/4 View', shortLabel: '3/4' },
  // [CAMERA_VIEW: third-person]
  { id: 'third-person', label: '3rd Person', shortLabel: '3rd Person' },
  // [CAMERA_VIEW: free-orbit]
  { id: 'free-orbit', label: 'Free Cam', shortLabel: 'Free Cam' },
];

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface CameraMovementContext {
  cameraYaw: number;
  // [CAMERA_VIEW: third-person]
  facingYawOverride?: number;
}

export interface CameraModeCapabilities {
  readonly showCrosshair: boolean;
  readonly usesPointerLock: boolean;
  readonly showGroundAimReticle: boolean;
  readonly aimMode: 'crosshair' | 'ground-pointer';
  getControlsHint(context: { isPointerLocked: boolean; prefix?: string }): string;
}

export interface CameraModeContext {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement | null;
  enableControls?: boolean;
  onPointerLockChange?: (locked: boolean) => void;
}

export interface CameraMode {
  readonly id: CameraModeId;
  readonly capabilities: CameraModeCapabilities;
  activate(ctx: CameraModeContext, target: CameraTarget | null): void;
  deactivate?(): void;
  update(dtSeconds: number, target: CameraTarget | null): void;
  getCameraYaw(): number;
  getAimPitch?(): number;
  getMovementContext(): CameraMovementContext;
  setInputSuspended?(suspended: boolean): void;
  setBuildModeActive?(active: boolean): void;
  isPointerLocked?(): boolean;
  exitPointerLock?(): void;
  reset(target: CameraTarget | null): void;
  dispose?(): void;
}
