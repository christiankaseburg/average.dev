# Building System & Scale Specification

This document defines the canonical spatial scale, grid snapping rules, reusable UI contract, rendering layers, structure selection/removal UX, and Colyseus multiplayer sync protocol for **Palisade**'s Age of Empires-style 3D building system.

---

## 1. Canonical Scale & Coordinate Standard

All world geometry, characters, structures, and future GLB models follow a single metric standard anchored to the `32×32` UV grid (`UV_MAP_CONFIG`) and the `1×1×1` player box (`PLAYER_BOX_CONFIG`).

- **Units & Axes**: `1.0 unit = 1.0 meter`, right-handed `Y-up`, forward facing **`+Z`**.
- **Origin & Grounding**: Every structure mesh is centered in `X/Z` at `(0, 0)` with its bottom flush at **`Y = 0`**.
- **Base Build Grid (`WORLD_GRID_CONFIG`)**:
  - `unitMeters: 1`
  - `cellSize: 1` (`1m × 1m` grid squares aligned directly to the `1×1` UV checker squares)
  - `rotationStepRad: Math.PI / 2` (`90°` orthogonal increments)
  - `maxBuildBatchSize: 64` (caps a single wall-drag placement batch)

### Reference Dimension Table

| Entity / Structure | Catalog | Grid Footprint | Dimensions (W × H × D) | Placement Mode | Notes |
| --- | --- | --- | --- | --- | --- |
| **UV Ground Map** | World | `32 × 32` cells | `32.0m × 0.0m × 32.0m` | — | Bounds `-16..+16` along X and Z |
| **Player Box** | Core | — | `1.0m × 1.0m × 1.0m` | — | Center at `Y = 0.5`; scale ruler |
| **Wall** (`wall`) | `CORE_STRUCTURES` | `1 × 1` cell | `1.0m × 1.5m × 0.4m` | `'line'` | Placeholder box + top cap; AoE drag runs |
| **Pillar** (`pillar`) | `CORE_STRUCTURES` | `1 × 1` cell | `0.6m × 1.8m × 0.6m` | `'single'` | Placeholder column + plinth (taller than wall) |
| **Gatehouse** (`gate_2x1`) | `SANDBOX_STRUCTURES` | `2 × 1` cells | `2.0m × 1.8m × 0.55m` | `'single'` | Playground-only test for mixed even/odd snapping |
| **Watchtower** (`watchtower_2x2`) | `SANDBOX_STRUCTURES` | `2 × 2` cells | `2.0m × 2.8m × 2.0m` | `'single'` | Playground-only test for multi-cell overlap |

> **Design rule**: Walls stand at `1.5×` player height (`1.5m`) and Pillars rise slightly above walls (`1.8m`) so junctions read clearly in both 3/4 and 3rd-person cameras.

---

## 2. Grid Snapping & Shared Validation Pipeline

Pure math lives in `libs/palisade-shared/src/building/building.ts` and runs identically on client (0ms previews and Playground commits) and server (authoritative validation):

1. **Rotation Snapping (`snapRotation90`)**: snaps to multiples of `π/2` normalized to `[-π, π]`; swaps `widthCells`/`depthCells` on odd quarter turns (`getEffectiveGridFootprint`).
2. **Odd vs. Even Axis Alignment (`snapAxisToGrid`)**: odd spans center inside checker squares (`floor(v / cellSize) + 0.5`); even spans center on grid intersections (`round(v / cellSize)`).
3. **Occupancy & Overlap (`computeOccupiedCellRange` / `doCellRangesOverlap`)**: half-open cell ranges `[minX, maxX) × [minZ, maxZ)` checked against map bounds (`isPlacementWithinMap`) and existing structures.
4. **Batch Validation (`applyValidatedPlacements`)**: shared by both `PalisadeRoom` (scoped to `getCoreStructureDefinition`) and `useDevStudio` (using `getStructureDefinition`), returning `{ accepted, rejected }`.

---

## 3. AoE Wall Line Placement Algorithm

When a structure has `placementMode: 'line'` (e.g., `wall`), `computeWallLinePlacements()` handles both single-click and click-and-drag placement:

- **Single-cell click**: places one segment using the player's current manual rotation (`R`).
- **Drag run**: builds an orthogonal L-path along the dominant axis first, auto-orients segments (`0` / `Math.PI / 2`), caps at `64`, and keeps invalid/overlapping cells visible in red wireframe (`#ef4444`) while excluding them on pointer release.

---

## 4. Reusable UI, Selection/Removal & Rendering Architecture

### Reusable Build Interface (`apps/palisade-web/src/components/builder/`)

- **`BuildPalette.tsx`**: Pure Chakra UI toolbar (`catalog: readonly StructureDefinition[]`, `on*` callbacks grouped at the bottom).
  - Game Rooms pass `CORE_STRUCTURES` (`Wall`, `Pillar`).
  - Dev Studio Playground passes `PLAYGROUND_STRUCTURES` plus `onClearAll`.
  - Shows a **Delete [Del]** button (or disabled **Not Owner** indicator) whenever a placed structure is selected.
- **`useBuildMode.ts`**: Shared hook managing:
  - Hotkeys: **`B`** toggle Build Mode, **`R`** rotate `+90°`, **`Delete`/`Backspace`** remove selected owned structure, **`Escape`** cancel drag / clear selection / exit Build Mode.
  - Dispatches `build/inputModeChanged` (`true`) across all of Build Mode to suspend camera Pointer Lock, and stops canvas `click` propagation even when no blueprint is selected.
  - **Blueprint armed (`selectedStructureId !== null`)**: hover raycasts ground (`engine.screenToGroundPoint()`), left-click/drag places structures, right-click cancels drag or exits Build Mode.
  - **No blueprint selected (`selectedStructureId === null`)**: hover raycasts placed structures (`engine.screenToStructureId()`), left-click selects & highlights a structure for deletion, **quick right-click (`<= 5px`)** on a structure deletes it immediately while staying in Build Mode, right-drag (`> 5px`) orbits the 3/4 camera, and quick right-click on empty ground exits Build Mode.

### Three.js Layers (`apps/palisade-web/src/engine/layers/`)

- **`structureMeshFactory.ts`**: Houses `StructureMeshResourceCache` (shared `BoxGeometry`, `EdgesGeometry`, base materials, and cached hover `#ef4444` / selected `#f59e0b` edge materials per `structureId`) plus wireframe preview builders.
- **`StructureLayer.ts`** (`id: 'structures'`): Subscribes to `['structures', 'selectedStructureId', 'hoveredStructureId']` (zero idle RAF cost), tags instances with `userData.structureInstanceId`, applies highlight states, implements `pickStructure(raycaster)`, and disposes the shared cache once in `dispose()`.
- **`BuildPreviewLayer.ts`** (`id: 'build-preview'`): Subscribes to `['buildPreview']` (zero idle RAF cost) and pools wireframe preview groups (valid `#3b82f6`, invalid `#ef4444`).

---

## 5. Colyseus Networking Contract

| Direction | Identifier | Payload / Schema | Purpose |
| --- | --- | --- | --- |
| **Client → Server** | `cmd:build:place` | `{ placements: Array<{ structureId, x, z, rotationY }> }` | Requests placing 1..64 `CORE_STRUCTURES` |
| **Client → Server** | `cmd:build:remove` | `{ structureId: string }` | Requests removing a structure created by the sender (`ownerSessionId === client.sessionId`) |
| **Server → Sender** | `evt:build:rejected` | `{ reason, message, structureId? }` | Reports rejected placements or unauthorized/missing removals (shown as a HUD notice) |
| **Server → All Clients** | `PalisadeState.structures` | `MapSchema<StructureSchema>` | Authoritative delta-synced world state |
