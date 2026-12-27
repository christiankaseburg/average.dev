# Core Three.js Engine

The Core lives in `apps/palisade-web/src/engine/core/` and is completely decoupled from React, Chakra UI, and Colyseus. It owns the WebGL lifecycle and coordinates an ordered stack of composable `SceneLayer` modules.

## Files

- `apps/palisade-web/src/engine/core/SceneLayer.ts` — Core contracts (`SceneLayer`, `SceneContext`, `WorldRenderState`, `RenderPlayerBox`).
- `apps/palisade-web/src/engine/core/PalisadeEngine.ts` — Engine orchestrator managing renderer, `CameraRig`, `LocalPlayerPredictor`, resize handling, animation loop, and layer lifecycle.
- `apps/palisade-web/src/engine/camera/` — Decoupled camera modes (`CameraMode.ts`, `ThreeQuarterCameraMode.ts`, `ThirdPersonCameraMode.ts`, `FreeOrbitCameraMode.ts`, `CameraRig.ts`).
- `apps/palisade-web/src/engine/input/KeyboardMovementInput.ts` — Pure WASD keyboard listener ignoring editable inputs and clearing on window blur.
- `apps/palisade-web/src/engine/prediction/LocalPlayerPredictor.ts` — Client-side prediction using shared `stepPlayerMovement()` and sequence-based reconciliation.
- `apps/palisade-web/src/engine/core/PalisadeEngine.spec.ts` — Unit tests verifying layer order, state updates, camera mode switching, local movement stepping, duplicate-ID rejection, and reverse-order disposal.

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
   - Attaches `CameraRig` (defaulting to `'three-quarter'`), managing three decoupled modes:
     - **`three-quarter`**: Follows the local player box, zooms via scroll/pinch, and orbits/tilts with Arrow keys (plus optional drag).
     - **`third-person`**: Over-the-shoulder shooter camera acquiring Pointer Lock on enter (releasing on exit/Esc), driven exclusively by mouse delta (`movementX`/`movementY`) with unclamped 360° yaw and clamped pitch. Positions behind and slightly right of the player pivot and aims downrange while `WASD` strafes relative to camera yaw and `aimRotationY` keeps the player facing forward.
     - **`free-orbit`**: Legacy `OrbitControls` free inspection camera kept isolated behind the optional mode toggle.
   - Registers initial layers via `addLayer()`, rejecting duplicate `id`s.
   - Attaches a `ResizeObserver` on the container element to keep camera aspect and renderer dimensions in sync.
2. **State Updates (`engine.setWorldState(state)`)**
   - Stores the latest `WorldRenderState`, reconciles/syncs `LocalPlayerPredictor` when `localSimulationMode` is `'networked'` or `'local'`, and immediately notifies every layer's `update(0, renderState)`.
3. **Render Loop (`engine.start()` / `engine.stop()`)**
   - Uses `requestAnimationFrame` with clamped `dtSeconds` (max `0.1s` to avoid tab-switch spikes).
   - Steps local player prediction using the active `movementInputProvider` and `cameraRig.getCameraYaw()`.
   - Updates `CameraRig` targeting the local player, invokes every layer's `update(dtSeconds, renderState)`, and calls `renderer.render(scene, camera)`.
4. **Teardown (`engine.dispose()`)**
   - Stops RAF loop, disconnects `ResizeObserver`, disposes `CameraRig`.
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
