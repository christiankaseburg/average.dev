import type * as THREE from 'three';
import type {
  PlayerAction,
  StructureDefinition,
  StructureSnapshot,
} from '@average.dev/palisade-shared';

export interface RenderPlayerBox {
  sessionId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  vx?: number;
  vz?: number;
  action?: PlayerAction;
  lastInputSeq?: number;
  isLocal?: boolean;
}

export interface BuildPreviewPlacement {
  x: number;
  z: number;
  rotationY: number;
  isValid: boolean;
}

export interface BuildPreviewState {
  active: boolean;
  structure: StructureDefinition | null;
  placements: BuildPreviewPlacement[];
}

export interface WorldRenderState {
  players: RenderPlayerBox[];
  structures?: StructureSnapshot[];
  buildPreview?: BuildPreviewState | null;
}

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
}

/**
 * Contract for composable, isolated Three.js scene layers.
 * Layers own the meshes/lights/textures they add to the scene and must dispose them cleanly.
 */
export interface SceneLayer {
  readonly id: string;
  init(ctx: SceneContext): void;
  update?(dtSeconds: number, state: WorldRenderState): void;
  dispose(): void;
}
