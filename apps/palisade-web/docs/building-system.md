# Building System & Scale Specification

This document defines the canonical spatial scale, grid snapping rules, reusable UI contract, rendering layers, and Colyseus multiplayer sync protocol for **Palisade**'s Age of Empires-style 3D building system.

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
| **Gatehouse** (`gate_2x1`) | `SANDBOX_STRUCTURES` | `2 × 1` cells | `2.0m × 1.8m × 0.55m` | `'single'` | Playground test for mixed even/odd snapping |
| **Watchtower** (`watchtower_2x2`) | `SANDBOX_STRUCTURES` | `2 × 2` cells | `2.0m × 2.8m × 2.0m` | `'single'` | Playground test for multi-cell overlap |

> **Design rule**: Walls stand at `1.5×` player height (`1.5m`) and Pillars rise slightly above walls (`1.8m`) so junctions read clearly in both 3/4 and 3rd-person cameras.

---

## 2. Grid Snapping & Cell Occupancy Rules

Pure math lives in `libs/palisade-shared/src/building.ts` and runs identically on client (for 0ms wireframe previews) and server (for authoritative validation):

1. **Rotation Snapping (`snapRotation90`)**:
   - Angles snap to multiples of `π/2` (`0°`, `90°`, `180°`, `-90°`), normalized to `[-π, π]`.
   - On odd quarter turns (`±90°`), `getEffectiveGridFootprint()` swaps `widthCells` and `depthCells`.
2. **Odd vs. Even Axis Alignment (`snapAxisToGrid`)**:
   - **Odd cell spans** (`1`, `3`, ...): snap center to **`Math.floor(v / cellSize) + 0.5`** so the object sits dead-center inside a `1×1` checker square.
   - **Even cell spans** (`2`, `4`, ...): snap center to **`Math.round(v / cellSize)`** so the object centers on a grid intersection and aligns flush with cell edges.
   - Centers are clamped to `[-halfMapCells + span / 2, halfMapCells - span / 2]`.
3. **Occupancy & Overlap (`computeOccupiedCellRange` / `doCellRangesOverlap`)**:
   - Each placed structure maps to a half-open integer cell range `[minX, maxX) × [minZ, maxZ)`.
   - Two structures overlap if and only if their ranges intersect on both X and Z axes.
   - Every occupied cell must lie within `[-16, 16]` on both axes (`isPlacementWithinMap`).

---

## 3. AoE Wall Line Placement Algorithm

When a structure has `placementMode: 'line'` (e.g., `wall`), `computeWallLinePlacements()` handles both single-click and click-and-drag placement:

- **Single-cell click**: If snapped `start` and `end` match the same cell, places one segment using the player's current manual rotation (`R` key).
- **Drag run**:
  - Builds an orthogonal L-path along the dominant axis first (`|dx| >= |dz|` steps along X, then Z; otherwise Z, then X).
  - Auto-orients horizontal segments to `rotationY = 0` and vertical segments to `rotationY = Math.PI / 2`.
  - Caps total segments at `WORLD_GRID_CONFIG.maxBuildBatchSize` (`64`).
  - Validates each step against both existing structures and earlier valid cells in the same run. Invalid cells remain visible in **red wireframe** (`#ef4444`) and are filtered out when releasing the pointer.

---

## 4. Reusable UI & Rendering Architecture

### Reusable Build Interface (`apps/palisade-web/src/components/builder/`)

- **`BuildPalette.tsx`**: Pure Chakra UI toolbar (`role="toolbar"`, `aria-pressed` states, min `44px` tap targets) driven by a `catalog: readonly StructureDefinition[]` prop.
  - **Game Rooms** pass `CORE_STRUCTURES` (`Wall`, `Pillar`).
  - **Dev Studio Playground** passes `PLAYGROUND_STRUCTURES` (`Wall`, `Pillar`, `Gatehouse 2×1`, `Watchtower 2×2`) plus an optional `onClearAll` callback.
- **`useBuildMode.ts`**: Shared hook managing:
  - Hotkeys: **`B`** toggle Build Mode, **`R`** rotate `+90°`, **`Escape`** cancel drag / exit Build Mode (ignored inside editable inputs).
  - Canvas pointer listeners for hover raycasting (`engine.screenToGroundPoint()`), left-click/drag placement, and right-click cancel/exit.
  - Capture-phase event isolation on `engine.getContainerElement()` (`pointerdown` and `click` with `{ capture: true }`): left-click placement stops propagation before reaching `<canvas>` (`CameraRig` / `OrbitControls`), keeping camera controls completely decoupled from build mode while right-drag, Arrow keys, and scroll/pinch zoom pass through untouched.
  - Calls generic `engine.exitPointerLock()` when entering build mode so an active 3rd-person pointer lock releases cleanly.

### Three.js Layers (`apps/palisade-web/src/engine/layers/`)

- **`structureMeshFactory.ts`**: Generates flat-shaded low-poly placeholder geometry with crisp `EdgesGeometry` outlines, plus matching wireframe preview meshes with a ground footprint rectangle at `Y = 0.025`.
- **`StructureLayer.ts`** (`id: 'structures'`): Diffs `WorldRenderState.structures` by `id`, syncing transforms in place and disposing removed GPU resources. Accepts a `StructureDefinitionResolver` for custom Playground catalogs.
- **`BuildPreviewLayer.ts`** (`id: 'build-preview'`): Pools wireframe preview groups for the active structure and colors valid placements blue (`#3b82f6`) and invalid/overlapping placements red (`#ef4444`).

---

## 5. Adding a New Structure or Real GLB Model

### Adding a New Structure

1. Add a `StructureDefinition` entry in `libs/palisade-shared/src/structureSpec.ts` (choose `CORE_STRUCTURES` for multiplayer or `SANDBOX_STRUCTURES` for Playground-only testing).
2. Follow the canonical metric standard: integer `gridFootprint` cell counts, metric `dimensions` grounded at `Y = 0`, and `'single'` or `'line'` `placementMode`.
3. Add a matching visual case in `createSolidStructureGroup()` inside `apps/palisade-web/src/engine/layers/structureMeshFactory.ts` (and an optional SVG icon in `BuildPalette.tsx`).
4. Both `PalisadeRoom` validation, `BuildPalette`, `BuildPreviewLayer`, and `StructureLayer` pick up the new definition automatically.

### Replacing Placeholders with GLB Models

1. Export the low-poly model to the metric standard (`1 unit = 1m`, `Y-up`, `+Z` forward, centered in `X/Z`, bottom flush at `Y = 0`).
2. Populate the optional `modelUrl` field on the `StructureDefinition`.
3. Inside `StructureLayer`, load and cache the GLB scene for `def.modelUrl`, clone per placed instance, and fall back to `createSolidStructureGroup(def)` while loading or when `modelUrl` is omitted. `BuildPreviewLayer` can derive its wireframe directly from the loaded geometry.

---

## 6. Colyseus Networking Contract

| Direction | Identifier | Payload / Schema | Purpose |
| --- | --- | --- | --- |
| **Client → Server** | `place_structures` | `{ placements: Array<{ structureId, x, z, rotationY }> }` | Requests placing 1..64 structures |
| **Client → Server** | `remove_structure` | `{ structureId: string }` | Requests removing a placed structure by ID |
| **Server → All Clients** | `PalisadeState.structures` | `MapSchema<StructureSchema>` (`id`, `structureId`, `x`, `y`, `z`, `rotationY`, `ownerSessionId`, `createdAt`) | Authoritative delta-synced world state |

`PalisadeRoom` treats every client placement as untrusted: it verifies the sender belongs to the room, sanitizes the batch (`sanitizePlaceStructuresPayload`), resolves the definition from `STRUCTURE_REGISTRY`, re-snaps coordinates via `snapWorldToGrid()`, checks `isPlacementWithinMap()` and `hasStructureOverlap()` against existing state and earlier accepted batch items, and commits valid `StructureSchema` entries so all connected and late-joining players stay synchronized.
