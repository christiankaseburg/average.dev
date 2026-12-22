---
name: greek-lowpoly-game-assets
description: >
  Use this skill when generating cohesive, performance-friendly 3D low-poly
  assets for the browser-based Three.js + Colyseus medieval Greek mythological
  multiplayer game. Covers visual style guidelines, color palette, flat shading,
  modular grid snapping standards, and the asset generation and rigging workflow.
---

# Greek Medieval Low-Poly Asset Generator

When tasked with generating 3D low-poly assets for the browser-based Three.js + Colyseus multiplayer game with a medieval Greek mythological theme, follow these guidelines and workflow steps to ensure cohesive, performance-friendly results.

## 1. Visual Style Guidelines

- **Geometry**: Clean faceted angular geometry, sharp polygon edges, readable silhouettes, flat-shaded planes in a clean stylized low-poly game aesthetic.
- **Color Palette**: Warm Mediterranean palette featuring sunbaked limestone/marble, terracotta roof tiles, weathered timber, burnished bronze, Spartan crimson, Athenian cerulean, olive foliage, and glowing celestial cyan accents.
- **Shading**: Flat-shaded or subtle diffuse gradient color-palette textures. Optimized for low draw-calls in Three.js (`MeshLambertMaterial` or `MeshStandardMaterial` with `flatShading: true`).

## 2. Canonical Barrowfolk Scale & Orientation Standard

Anchored to the live `Character.glb` rig (`minY: -0.0218m`, `maxY: 1.7494m` → **`1.77m` tall**).

- **Units & Axes**: `1.0 unit = 1.0 meter`, Three.js `Y-up`, forward facing **`+Z`** (Blender **`-Y`**).
- **Origin / Pivot**: Centered in `X/Z` at `(0, 0)`, bottom flush on **`Y = 0`**.
- **Grid & Snap**: Primary grid **`2.0m`**, fine grid **`1.0m`**, rotation step **`45°`**.

| Asset Class | Target Dimensions (W × D × H) | Collision / Snap Notes |
|---|---|---|
| Playable Hero (`Character.glb`) | `~0.8m × 0.5m × 1.77m` | `0.5m` radius (master reference ruler) |
| Standard Creep NPC (`harpy_creep`) | `~1.9m × 0.42m × 1.80m` | `0.55m` radius |
| Boss NPC (`minotaur_boss`) | `~2.3m × 1.5m × 2.80m` | `0.80m` radius (~`1.6×` hero height) |
| Low Barrier (`wood_fence`) | `2.0m × 0.35m × 1.15m` | Chain sockets `[-1, 0, 0]` / `[1, 0, 0]`; blocks movement only |
| Fortification Wall (`limestone_wall`) | `2.0m × 0.42m × 2.00m` | Chain sockets `[-1, 0, 0]` / `[1, 0, 0]`; blocks movement + projectiles |
| Defensive Tower (`ballista_tower`) | `2.6m × 2.3m × 3.60m` visual | `2.0m × 2.0m` grid collider; blocks movement + projectiles |
| Trees / Boulders (map nodes) | Trees `3.5–5.0m` H (`0.6m` stump); Boulders `1.5–2.2m` W (`0.35m` rubble) | Individual GLBs for `InstancedMesh` |
| Small Items / Potions | `0.25m – 1.2m` max extent (`~0.35m` H for potions) | Pivot at grip or bottom-center |
| Map Ground Tiles (`tile_limestone_plaza`, `tile_cobble_path`, `tile_resource_ground`) | `2.0m × 2.0m × 0.10m` (`1×1` grid) | `topFlushY = 0` (walkable top flush at `Y = 0`, skirt below `0`); `InstancedMesh` |
| Perimeter Border Cliff (`border_cliff`) | `4.0m × 1.5m × 2.40m` H | Straight ends for seamless tiling; `InstancedMesh` |
| Wall Junction Pillar (`wall_junction_pillar`) | `0.55m × 0.55m × 2.15m` H | Auto-placed at snapped wall joints; `InstancedMesh` |
| Landmark / Clutter Props (`ruin_pillar`, `olive_shrub`) | Pillar `1.1m × 1.1m × 3.0m` H; Shrub `1.0m × 1.0m × 0.55m` H | Pillar `0.55m` solid collider; Shrub non-blocking; `InstancedMesh` |

## 3. Asset Generation Workflow (Smart Topology First)

1. **Concept Image**: Use `text_to_image` (model: `gpt-image-2-5-flare`) with an isolated single asset on a clean neutral studio backdrop, isometric view.
2. **3D Conversion — Always Use Smart Topology**:
   - Explicitly route **all** future 3D generation through **Smart Topology** (low-poly game model) with an explicit target polycount so models arrive browser-ready without heavy decimation:
     - **Map ground tiles / stumps / rubble / shrubs**: **`150 – 300` triangles** (`512×512` WebP max, `InstancedMesh`)
     - **Small props / pickups / resource rubble**: `150 – 500` triangles
     - **Resource nodes & border cliffs (trees, boulders, cliffs, pillars)**: `300 – 750` triangles (`512×512` WebP max, `InstancedMesh`)
     - **Modular structures & NPCs**: **`1,000 – 1,500` triangles** (default target: **`1,200` triangles**)
3. **Rigging**: For humanoid or creature NPCs, run `rigging` (`biped` or `quadruped`) to enable browser-ready animations.

## 4. Three-Tier Asset Pipeline Lifecycle

Raw Meshy.ai / Blender files are **never** served directly by Vite or committed to Git.

| Tier | Path | Tracked in Git? | Purpose |
|---|---|---|---|
| **Development** | `assets/development/meshi.ai/barrowfolk/` | No (`.gitignore`) | Raw high-poly `.blend` sculpts & downloads |
| **Staging** | `assets/staging/barrowfolk/` | No (`.gitignore`) | Cleaned, decimated, low-poly editable `.blend` files + exported `.glb`s |
| **Production** | `assets/production/barrowfolk/models/` | Yes | Final deduplicated, WebP-compressed, quantized, Meshopt `.glb` files + `manifest.json` only (no `.blend` files) |
| **Runtime Public** | `apps/barrowfolk-web/public/assets/models/` | Yes | Mirror of Production served by Vite |

### Pipeline Commands (run from monorepo root)

- `yarn assets:barrowfolk:stage` — Runs `apps/barrowfolk-web/scripts/stage-meshy-assets.py` via headless Blender (`development → staging`: saves low-poly `.blend` + `.glb`)
- `yarn assets:barrowfolk:export-staged` — Re-exports `.glb` files from manually edited `.blend` files in `assets/staging/barrowfolk/` without re-decimating
- `yarn assets:barrowfolk` — Runs `apps/barrowfolk-web/scripts/optimize-assets.mjs` (`staging → production → public/assets/models`, `.glb` + `manifest.json` only)
