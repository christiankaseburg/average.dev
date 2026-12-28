# Core Three.js Engine

The Core lives in `apps/palisade-web/src/engine/core/` and is completely decoupled from React, Chakra UI, and Colyseus. It owns the WebGL lifecycle, accepts typed `EngineAction` commands via `dispatch()`, exposes low-frequency UI snapshots via `subscribeUi()` / `getUiSnapshot()`, and coordinates a subscription-based stack of `SceneLayer` modules.

## Files

- `apps/palisade-web/src/engine/core/EngineActions.ts` — `LocalSimulationMode`, `EngineEvent`, `EngineAction`, and `EngineUiSnapshot`.
- `apps/palisade-web/src/engine/core/SceneLayer.ts` — Core contracts (`SceneLayer`, `SceneContext`, `WorldRenderState`, `WorldStateKey`, `RenderPlayerCharacter`).
- `apps/palisade-web/src/engine/core/PalisadeEngine.ts` — Engine orchestrator managing renderer, `CameraRig`, `LocalPlayerPredictor`, `dispatch()`, raycasting/structure picking, RAF loop, and layer subscriptions.
- `apps/palisade-web/src/engine/camera/` — Decoupled camera modes owning their own DOM listeners (`CameraMode.ts`, `cameraDomUtils.ts`, `ThreeQuarterCameraMode.ts`, `ThirdPersonCameraMode.ts`, `FreeOrbitCameraMode.ts`, `CameraRig.ts`).
- `apps/palisade-web/src/engine/input/KeyboardMovementInput.ts` — Pure WASD keyboard listener ignoring editable inputs and clearing on window blur.
- `apps/palisade-web/src/engine/prediction/LocalPlayerPredictor.ts` — Client-side prediction using shared `stepPlayerMovement()`, elapsed-timestamp `recordSentInput()`, and sequence-based reconciliation.

## Typed Command Dispatch (`engine.dispatch`)

All updates enter `PalisadeEngine` through one discriminated union (`EngineAction`):

- `world/playersSynced` — Updates player snapshots and reconciles/syncs `LocalPlayerPredictor`.
- `world/structuresSynced` — Updates placed structure snapshots.
- `build/previewUpdated` — Updates wireframe placement preview state.
- `build/structureSelected` / `build/structureHovered` — Updates structure highlight edge states.
- `build/inputModeChanged` — Suspends or resumes camera Pointer Lock input during Build Mode.
- `camera/modeSet` / `camera/reset` — Switches camera modes (emitting `evt:camera:modeChanged` and updating `EngineUiSnapshot`) or resets the active camera.
- `simulation/modeSet` — Sets `'none' | 'local' | 'networked'`.
- `event/emitted` — Broadcasts transient `EngineEvent`s (`evt:build:rejected`, `evt:camera:modeChanged`) to subscribed layers.

## Subscription-Based `SceneLayer` Interface

```ts
export interface SceneLayer {
  readonly id: string;
  readonly subscribedStates?: readonly WorldStateKey[];
  readonly subscribedEvents?: readonly EngineEvent['type'][];
  init(ctx: SceneContext): void;
  onStateChange?(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void;
  onEvent?(event: EngineEvent, state: WorldRenderState): void;
  onTick?(dtSeconds: number, state: WorldRenderState): void;
  pickStructure?(raycaster: THREE.Raycaster): string | null;
  dispose(): void;
}
```

- Static and discrete layers (`EnvironmentLayer`, `UvEditorMapLayer`, `StructureLayer`, `BuildPreviewLayer`) omit `onTick()`, so `PalisadeEngine` skips them completely during 60fps `requestAnimationFrame` frames.
- `PlayerCharacterLayer` subscribes to `['players']` and implements `onTick()` for remote interpolation, local rotation damping, animation updates, and character model resolution.
- `StructureLayer` subscribes to `['structures', 'selectedStructureId', 'hoveredStructureId']` and implements `pickStructure(raycaster)`.

## Decoupled Camera Views

Each `CameraMode` owns its own DOM listeners (attached in `activate()`, removed in `deactivate()`), declares UI capability metadata (`showCrosshair`, `usesPointerLock`, `getControlsHint`), and provides `getMovementContext()` (`{ cameraYaw, facingYawOverride? }`). View-specific files and fields are tagged with grep-able markers:

- `// [CAMERA_VIEW: three-quarter]` — Follow camera with Arrow/drag/wheel/pinch controls.
- `// [CAMERA_VIEW: third-person]` — Over-the-shoulder Pointer Lock camera with crosshair and downrange aim override.
- `// [CAMERA_VIEW: free-orbit]` — Legacy `OrbitControls` free inspection camera.

## React Integration (`PalisadeViewportContext`)

- `usePalisadeViewportController()` buffers initial dispatches before `<PalisadeCanvas />` mounts and exposes `uiSnapshot` via `useSyncExternalStore`.
- `PalisadeCanvas.tsx` is a pure WebGL mount host with **one** mount/dispose `useEffect` and zero state-sync effects.
- `ViewportHud.tsx` reads capability flags (`showCrosshair`, `getControlsHint`) without hardcoding camera mode IDs.

## Adding a New Layer

1. Implement `SceneLayer` in `apps/palisade-web/src/engine/layers/<YourLayer>.ts`.
2. Declare minimal `subscribedStates` / `subscribedEvents` and implement `onTick()` only if per-frame animation is required.
3. Track every geometry, material, texture, and light you create and dispose them in `dispose()`.
4. Register the layer inside `PalisadeCanvas.tsx`.
