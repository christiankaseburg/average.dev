# Core Three.js Engine

The Core lives in `apps/palisade-web/src/engine/core/` and is completely decoupled from React, Chakra UI, and Colyseus. It owns the WebGL lifecycle and coordinates an ordered stack of composable `SceneLayer` modules.

## Files

- `apps/palisade-web/src/engine/core/SceneLayer.ts` — Core contracts (`SceneLayer`, `SceneContext`, `WorldRenderState`, `RenderPlayerBox`).
- `apps/palisade-web/src/engine/core/PalisadeEngine.ts` — Engine orchestrator managing renderer, camera, controls, resize handling, animation loop, and layer lifecycle.
- `apps/palisade-web/src/engine/core/PalisadeEngine.spec.ts` — Unit tests verifying layer order, state updates, duplicate-ID rejection, and reverse-order disposal.

## Core Interfaces

```ts
export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
}

export interface SceneLayer {
  readonly id: string;
  init(ctx: SceneContext): void;
  update?(dtSeconds: number, state: WorldRenderState): void;
  dispose(): void;
}
```

Every layer receives the shared `SceneContext` once during `init`, optional per-frame/state updates during `update`, and is guaranteed to have `dispose()` called on removal or engine teardown.

## Lifecycle

1. **Construction (`new PalisadeEngine(options)`)**
   - Creates `THREE.Scene` and `THREE.PerspectiveCamera` positioned at `(16, 15, 18)` looking at `(0, 0.5, 0)`.
   - Creates `THREE.WebGLRenderer` (or uses an injected `rendererFactory` for unit tests) with:
     - `pixelRatio` clamped to `Math.min(window.devicePixelRatio || 1, 2)` for crisp rendering without exhausting mobile GPUs.
     - `PCFSoftShadowMap` shadows and `ACESFilmicToneMapping`.
     - `touchAction = 'none'` on the canvas so mobile touch gestures drive the camera smoothly instead of scrolling the page.
   - Attaches `OrbitControls` with damping and `maxPolarAngle = Math.PI / 2 - 0.05` so users can orbit/zoom with mouse or touch without clipping under the ground plane.
   - Registers initial layers via `addLayer()`, rejecting duplicate `id`s.
   - Attaches a `ResizeObserver` on the container element to keep camera aspect and renderer dimensions in sync.
2. **State Updates (`engine.setWorldState(state)`)**
   - Stores the latest `WorldRenderState` and immediately notifies every layer's `update(0, state)`.
3. **Render Loop (`engine.start()` / `engine.stop()`)**
   - Uses `requestAnimationFrame` with clamped `dtSeconds` (max `0.1s` to avoid tab-switch spikes).
   - Updates `OrbitControls`, invokes every layer's `update(dtSeconds, worldState)`, and calls `renderer.render(scene, camera)`.
4. **Teardown (`engine.dispose()`)**
   - Stops RAF loop, disconnects `ResizeObserver`, disposes `OrbitControls`.
   - Disposes layers in **reverse registration order**.
   - Disposes the `WebGLRenderer` and removes its `<canvas>` from the container.

## How It Is Used in React

React connects to the engine through a single thin bridge component: `apps/palisade-web/src/components/scene/PalisadeCanvas.tsx`.

- Mounts `PalisadeEngine` once with `[new EnvironmentLayer(), new UvEditorMapLayer(), new PlayerBoxLayer()]`.
- Forwards changing `players` props via `engine.setWorldState({ players })` so the WebGL context is never torn down on state updates.
- Supports camera reset via an incrementing `resetCameraSeq` prop.
- Calls `engine.dispose()` on unmount.

## Adding a New Layer

1. Implement `SceneLayer` in `apps/palisade-web/src/engine/layers/<YourLayer>.ts`.
2. Track every geometry, material, texture, and light you create and call `.dispose()` in `dispose()`.
3. Register the layer in `PalisadeCanvas.tsx` (or conditionally for specific modes such as Developer Studio tools).
