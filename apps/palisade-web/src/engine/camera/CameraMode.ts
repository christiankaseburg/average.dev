import type * as THREE from 'three';

export type CameraModeId = 'three-quarter' | 'third-person' | 'free-orbit';

export interface CameraModeOption {
  id: CameraModeId;
  label: string;
  shortLabel: string;
}

export const CAMERA_MODE_OPTIONS: readonly CameraModeOption[] = [
  { id: 'three-quarter', label: '3/4 View', shortLabel: '3/4' },
  { id: 'third-person', label: '3rd Person', shortLabel: '3rd Person' },
  { id: 'free-orbit', label: 'Free Cam', shortLabel: 'Free Cam' },
];

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface CameraControlInput {
  arrowLeft: boolean;
  arrowRight: boolean;
  arrowUp: boolean;
  arrowDown: boolean;
  wheelDeltaY: number;
  dragDeltaX: number;
  dragDeltaY: number;
  pinchDelta: number;
  pointerLookDeltaX: number;
  pointerLookDeltaY: number;
}

export interface CameraModeContext {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement | null;
}

export interface CameraMode {
  readonly id: CameraModeId;
  readonly usesPointerLock?: boolean;
  activate(ctx: CameraModeContext, target: CameraTarget | null): void;
  deactivate?(): void;
  update(dtSeconds: number, target: CameraTarget | null, input: CameraControlInput): void;
  getCameraYaw(): number;
  getAimRotationY?(): number | undefined;
  reset(target: CameraTarget | null): void;
  dispose?(): void;
}
