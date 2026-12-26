import type * as THREE from 'three';

export interface RenderPlayerBox {
  sessionId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  isLocal?: boolean;
}

export interface WorldRenderState {
  players: RenderPlayerBox[];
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
