# Building System & Scale Specification

This document defines the canonical spatial scale, grid snapping rules, reusable UI contract, rendering layers, structure selection/removal UX, and Colyseus multiplayer sync protocol for **Palisade**'s Age of Empires-style 3D building system.

---

## 1. Canonical Scale & Coordinate Standard

All world geometry, characters, structures, and future GLB models follow a single metric standard anchored to the **`1.70m` Hero (`character_base`)**, **`1.90m` Wood Fence (`wood_wall`)**, and the `32×32` `1m` UV grid (`UV_MAP_CONFIG`). See [Model Sizing & Proportion Guide](./model-sizing-guide.md) for the full archetype table and Blender `ScaleAnchor_*` workflow.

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
| **Wall** (`wall`) | `CORE_STRUCTURES` | `1 × 1` cell | `1.0m × 1.5m × 0.4m` | `'line'` | Placeholder box + top cap; AoE drag runs & `Shift+drag` box |
| **Wood Wall** (`wood_wall`) | `CORE_STRUCTURES` | `1 × 1` cell | `1.0m × 1.9m × 0.34m` | `'line'` | Modular GLB kit (`wood_wall_straight`/`arm`/`post`); AoE drag runs & `Shift+drag` box |
| **Wood Tower** (`wood_tower`) | `CORE_STRUCTURES` | `3 × 3` cells | `2.93m × 5.50m × 3.61m` | `'single'` | GLB watchtower with front ladder (`sides: 'non_front'`, `edgeInsetMeters: 0.22`); deck at `~2.80m`, shaft centered via `OriginAnchor` |

> **Design rule**: Anchor structures to the **`1.70m` Hero** and **`1.90m` Wood Fence** (`1.12×` hero height). Scale roofed or multi-story structures uniformly using functional landmarks (door lintel `≥ 2.15m`, story eaves `~2.45m`, watchtower deck `~2.80m`) rather than total bounding-box height.

---

## 2. Grid Snapping & Shared Validation Pipeline

Pure math lives in `libs/palisade-shared/src/building/building.ts` and runs identically on client (0ms previews and Playground commits) and server (authoritative validation):

1. **Rotation Snapping (`snapRotation90`)**: snaps to multiples of `π/2` normalized to `[-π, π]`; swaps `widthCells`/`depthCells` on odd quarter turns (`getEffectiveGridFootprint`).
2. **Odd vs. Even Axis Alignment (`snapAxisToGrid`)**: odd spans center inside checker squares (`floor(v / cellSize) + 0.5`); even spans center on grid intersections (`round(v / cellSize)`).
3. **Occupancy & Overlap (`computeOccupiedCellRange` / `doCellRangesOverlap`)**: half-open cell ranges `[minX, maxX) × [minZ, maxZ)` checked against map bounds (`isPlacementWithinMap`) and existing structures.
4. **Batch Validation (`applyValidatedPlacements`)**: shared by both `PalisadeRoom` (scoped to `getCoreStructureDefinition`) and `useDevStudio` (using `getStructureDefinition`), returning `{ accepted, rejected }`.

---

## 3. AoE Wall Auto-Tiling, Structure Bridging & Drag Placement

### Cardinal Auto-Tiling (`libs/palisade-shared/src/building/wallConnections.ts`)

Walls derive their visual shape deterministically from existing `StructureSnapshot` positions (no extra Colyseus schema fields required):

- **4-bit cardinal mask**: `NORTH (-Z) = 1`, `EAST (+X) = 2`, `SOUTH (+Z) = 4`, `WEST (-X) = 8`.
- **Canonical shapes** oriented via Three.js `+Y` rotation (`visualRotationY`):
  - `isolated` (`0` neighbors): `1.0m × 1.50m × 0.40m` segment respecting `rotationY`.
  - `straight` (`N|S`, `E|W`): flush `1.0m` wall span (+ any inset bridge).
  - `end` (`1` neighbor): raised AoE end post (`0.48m × 1.50m` shaft + `0.54m × 0.14m` cap = `1.64m` total height) flush with the outer cell edge and an arm connecting to the neighbor.
  - `corner` (`2` perpendicular), `tee` (`3`), `cross` (`4`): centered raised AoE post (`0.48m × 1.50m` shaft + `0.54m × 0.14m` cap = `1.64m` total height) with non-overlapping directional arms meeting neighbor edges flush at `±0.50m + inset`.

### Per-Structure `wallConnection` Configuration

Each `StructureDefinition` may declare `wallConnection`:

- `enabled` (default `true` when present): allows adjacent walls to attach.
- `actsAsWall`: marks the structure as an auto-tiling wall segment (`wall`).
- `sides`: `'all'` (`wall`, `wood_wall`), `'x_ends'` (available for future gates), or `'non_front'` (`wood_tower`, skipping the front `+Z` ladder face).
- `mode`: `'auto'` (default — adjacent walls procedurally bridge `edgeInsetMeters` into structures like `wood_tower` `0.22m`) or `'model'` (default when `modelUrl` is set — custom 3D models own their seam flush at the cell boundary with `0m` procedural inset).
- Callers can also pass `{ autoBridgeStructures: false }` to restrict connections strictly to wall-to-wall.

### Line, Box & Anchor Dragging (`computeWallLinePlacements`)

When a structure has `placementMode: 'line'` (e.g., `wall`, `wood_wall`), `computeWallLinePlacements()` handles single clicks, orthogonal L-shaped drags, and **`Shift + Drag`** 4-sided rectangular box perimeter drags:

- **Single-cell click**: places one segment using the player's current manual rotation (`R`).
- **L-drag (`dragMode: 'line'`)**: builds an orthogonal L-path along the dominant axis first, capped at `64`.
- **`Shift + Drag` (`dragMode: 'box'`)**: builds a closed 4-sided rectangular wall perimeter with zero duplicate corner cells, toggling live mid-drag when pressing or releasing `Shift`. Towers are placed manually where desired.
- **Existing wall anchors (`status: 'existing_anchor'`)**: starting, crossing, or ending a drag on an existing `wall` (or matching structure) cell marks it as an emerald (`#22c55e`) connection anchor instead of a red (`#ef4444`) blocked overlap; it is skipped during placement while neighboring walls auto-update into corners/tees/crosses.
- **Live corner/junction previews**: `useBuildMode` evaluates virtual neighbor profiles combining placed structures with valid preview cells so `BuildPreviewLayer` displays raised corner/end/junction posts while dragging.

---

## 4. Reusable UI, Selection/Removal & Rendering Architecture

### Reusable Build Interface (`apps/palisade-web/src/components/builder/`)

- **`BuildPalette.tsx`**: Pure Chakra UI toolbar (`catalog: readonly StructureDefinition[]`, `on*` callbacks grouped at the bottom).
  - Game Rooms pass `CORE_STRUCTURES` (`Wall`, `Wood Wall`, `Wood Tower`).
  - Dev Studio Playground passes `PLAYGROUND_STRUCTURES` (currently equal to `CORE_STRUCTURES`, with an empty `SANDBOX_STRUCTURES` extension slot) plus `onClearAll`.
  - Shows a **Delete [Del]** button (or disabled **Not Owner** indicator) whenever a placed structure is selected.
- **`useBuildMode.ts`**: Shared hook managing:
  - Hotkeys: **`B`** toggle Build Mode, **`R`** rotate `+90°`, **`Delete`/`Backspace`** remove selected owned structure, **`Escape`** cancel drag / clear selection / exit Build Mode.
  - Dispatches `build/inputModeChanged` (`true`) across all of Build Mode to suspend camera Pointer Lock, and stops canvas `click` propagation even when no blueprint is selected.
  - **Blueprint armed (`selectedStructureId !== null`)**: hover raycasts ground (`engine.screenToGroundPoint()`), left-click/drag places structures, right-click cancels drag or exits Build Mode.
  - **No blueprint selected (`selectedStructureId === null`)**: hover raycasts placed structures (`engine.screenToStructureId()`), left-click selects & highlights a structure for deletion, **quick right-click (`<= 5px`)** on a structure deletes it immediately while staying in Build Mode, right-drag (`> 5px`) orbits the 3/4 camera, and quick right-click on empty ground exits Build Mode.

### Three.js Layers (`apps/palisade-web/src/engine/layers/`)

- **`structureMeshFactory.ts`**: Houses `computeWallVariantBoxParts` (raised AoE post + non-overlapping arm spans + local inset bridging), `StructureMeshResourceCache` (shared `BoxGeometry`, `EdgesGeometry`, base materials, and cached hover `#ef4444` / selected `#f59e0b` edge materials keyed per definition and canonical wall variant), plus wireframe preview builders.
- **`StructureLayer.ts`** (`id: 'structures'`): Subscribes to `['structures', 'selectedStructureId', 'hoveredStructureId']` (zero idle RAF cost), computes `computeAllWallConnectionProfiles` per sync to re-tile neighboring walls cleanly on add/remove, tags instances with `userData.structureInstanceId`, preserves highlight states across variant rebuilds, implements `pickStructure(raycaster)`, and disposes the shared cache once in `dispose()`.
- **`BuildPreviewLayer.ts`** (`id: 'build-preview'`): Subscribes to `['buildPreview']` (zero idle RAF cost) and pools wireframe preview groups per canonical wall variant (valid `#3b82f6`, existing wall anchor `#22c55e`, blocked `#ef4444`).

---

## 5. Colyseus Networking Contract

| Direction | Identifier | Payload / Schema | Purpose |
| --- | --- | --- | --- |
| **Client → Server** | `cmd:build:place` | `{ placements: Array<{ structureId, x, z, rotationY }> }` | Requests placing 1..64 `CORE_STRUCTURES` |
| **Client → Server** | `cmd:build:remove` | `{ structureId: string }` | Requests removing a structure created by the sender (`ownerSessionId === client.sessionId`) |
| **Server → Sender** | `evt:build:rejected` | `{ reason, message, structureId? }` | Reports rejected placements or unauthorized/missing removals (shown as a HUD notice) |
| **Server → All Clients** | `PalisadeState.structures` | `MapSchema<StructureSchema>` | Authoritative delta-synced world state |
