# Palisade Model Sizing & Proportion Guide

This guide defines how **Palisade** sizes every 3D character, NPC, structure, prop, tree, and handheld item so all models look cohesive side by side—whether created in Blender or generated through Meshy.ai.

The machine-readable source of truth lives in [`libs/palisade-shared/src/assets/scaleStandards.ts`](../../../../libs/palisade-shared/src/assets/scaleStandards.ts) (`PALISADE_SCALE_ANCHORS` and `SCALE_ARCHETYPES`).

---

## 1. Canonical Scale Anchors

Everything in Palisade uses **`1.0 unit = 1.0 meter`**, right-handed **`Y-up`**, forward facing **`+Z`** in Three.js/glTF (Blender **`-Y`** with `export_yup=True`), anchored to two locked visual references:

| Anchor | Value | Role |
| --- | --- | --- |
| **Hero Height (`character_base`)** | **`1.70m`** H × `0.79m` shoulder W | Master human reference ruler for all characters, doors, props, and structures |
| **Hero Personal Ring** | **`0.96m`** diameter (`0.48m` radius) | Fits cleanly inside a single `1m × 1m` grid cell |
| **Wood Fence (`wood_wall_straight`)** | **`1.90m`** H × `1.00m` W (`1.12×` hero) | Canonical palisade fence height—slightly taller than the hero |
| **Build Grid (`WORLD_GRID_CONFIG`)** | **`1.00m × 1.00m`** cells | Odd spans center in cells (`0.5`); even spans center on grid lines (`0.0`) |
| **Doorway Minimum** | **`≥ 2.15m`** H × `≥ 1.35m` W | Believable human clearance for cabins, halls, and gatehouses |
| **Single Story (Floor to Eaves)** | **`~2.45m`** | Standard room/wall height before roof pitch begins |
| **Watchtower Deck Target** | **`~2.80m`** | Sits cleanly above the `1.90m` palisade fence for clear sightlines and scale |
| **Ladder Minimum Width** | **`≥ 0.55m`** | Fits hero shoulders/feet realistically when viewing or climbing later |

> **Design Philosophy**: Structures are currently non-enterable, non-climbable solid exteriors, **but** they are authored at **1:1 visual hero proportions** so players never look like giants beside buildings—and future climbing or interior features align naturally without re-gridding assets.

---

## 2. Why Bounding-Box `targetHeight` Fails (The `wood_tower` Case Study)

Previously, `stage-assets.py` scaled every asset purely by its total outer bounding box (`targetHeight`). That works for a flat **palisade fence** (where `100%` of height is wall height), but **breaks on any roofed or multi-story structure**:

| Metric | Old `wood_tower` (`targetHeight: 3.20m`) | New `wood_tower` (`ScaleAnchor_Deck: 2.80m`) |
| --- | --- | --- |
| Grid Footprint | `2 × 2` cells (`2.0m × 2.0m`) | **`3 × 3` cells** (`3.0m × 3.0m`) |
| Total Dimensions (W × H × D) | `1.71m × 3.20m × 2.10m` | **`2.93m × 5.50m × 3.61m`** |
| Platform Deck Height | `~1.63m` *(below the `1.90m` fence)* | **`~2.80m`** *(+0.90m above the `1.90m` fence)* |
| Centering | Bounding box *(ladder pushed back wall `-0.21m`)* | **`OriginAnchor`** *(deck centered to `±0.003m`)* |
| Wall-Band Inset (`1.0–1.9m`) | `0.24m` *(asymmetric back vs. sides)* | **`0.22m`** *(symmetric Left/Back/Right)* |
| Visual Scale vs. Hero (`1.70m`) | `1.88×` hero total *(hero towered over deck)* | **`3.23×` hero total** *(imposing 2-story watchtower)* |

---

## 3. Feature-Anchored Scaling (`ScaleAnchor_*` & `OriginAnchor`)

Rather than guessing outer `targetHeight` values in JSON, place lightweight **Blender Empties** in your source `.blend` file:

1. **`ScaleAnchor_<Feature>`** (e.g., `ScaleAnchor_Deck`, `ScaleAnchor_Door`, `ScaleAnchor_Eaves`):
   - Placed at the top `Z` coordinate of the functional feature (e.g., flat deck surface, door lintel top, or wall eaves).
   - Configured in `apps/palisade-web/assets-src/pipeline.config.json`:
     ```json
     "scaleMode": "uniform_by_anchor",
     "scaleAnchorNode": "ScaleAnchor_Deck",
     "targetFeatureHeight": 2.8
     ```
   - `stage-assets.py` computes one **uniform scale factor** (`targetFeatureHeight / (anchor_z - min_z)`) and applies it identically across X, Y, and Z. Roofs, chimneys, and finials then rise to whatever height their architecture naturally dictates.

2. **`OriginAnchor`**:
   - Placed at the `(X, Y)` center of the **main load-bearing footprint** (ignoring protruding front ladders, stairs, porches, or eaves).
   - Configured with:
     ```json
     "centerMode": "anchor_xy",
     "originAnchorNode": "OriginAnchor"
     ```
   - Prevents protruding features from pushing the back wall outside its grid cells and keeps `edgeInsetMeters` symmetric across non-front wall-connection sides.

Both `ScaleAnchor_*` and `OriginAnchor` are kept inside the staged `.blend` file for future editing and **stripped automatically** from exported `.glb` files.

### Supported `scaleMode` Options in `stage-assets.py`

| `scaleMode` | Behavior | Best For |
| --- | --- | --- |
| `"uniform_by_anchor"` | Uniform scale so `anchor.z - min_z == targetFeatureHeight` | Towers, cabins, gatehouses, halls, workstations |
| `"uniform_by_footprint"` | Uniform scale fitting within `targetWidth × targetDepth` | Props constrained strictly to a cell box |
| `"uniform_by_height"` | Uniform scale matching total height (`targetHeight`) | Characters, NPCs, simple unroofed barriers |
| `"uniform_by_width"` | Uniform scale matching total width (`targetWidth`) | Straight wall bays or horizontal spans |
| `"fit_box"` | Explicit non-uniform scale (warns if ratio diverges `> 15%`) | Modular tileable wall slices (`wood_wall_straight`, `wood_wall_arm`) |

---

## 4. Scale Archetype Reference Table

Mirrored from `SCALE_ARCHETYPES` in `@average.dev/palisade-shared`:

| Archetype ID | Scale Driver | Target Driver Range | Expected Total Height | Footprint Guidance |
| --- | --- | --- | --- | --- |
| `character_human` | Total height | `1.65 – 1.75m` | `1.65 – 1.75m` | `0.96m` ring inside `1×1` |
| `npc_humanoid` | Total height | `1.60 – 1.85m` | `1.60 – 1.85m` | `1×1` clearance |
| `npc_boss` | Total height | `2.50 – 3.10m` | `2.50 – 3.10m` | `2×2` clearance (`~1.5×–1.8×` hero) |
| `barrier_low` | Total height | `0.95 – 1.15m` | `0.95 – 1.15m` | `1×1` modular cell |
| `wall_palisade` | Total height | `1.85 – 1.95m` | `1.85 – 2.10m` | `1×1` modular cell (posts up to `2.05m`) |
| `wall_fortified` | Deck height | `2.20 – 2.45m` | `3.00 – 3.40m` | `1×1` or `2×1` bay |
| `gatehouse` | Door / arch clear | `2.20 – 2.45m` | `3.80 – 4.80m` | `3×1` or `3×2` cells (`≥ 1.60m` wide opening) |
| `building_1_story` | Door height | `2.15 – 2.25m` | `3.60 – 4.60m` | `3×3` to `4×4` cells (eaves `2.40–2.65m`) |
| `tower_watch` | Deck height | `2.40 – 2.85m` | `4.80 – 5.80m` | `3×3` cells (`OriginAnchor` on shaft) |
| `prop_waist` | Total height | `0.75 – 1.00m` | `0.75 – 1.00m` | Fits inside `1×1` cell |
| `prop_table` | Total height | `0.80 – 0.95m` | `0.80 – 0.95m` | `1×1` or `2×1` cells |
| `tree_standard` | Trunk clearance | `2.20 – 2.80m` | `4.50 – 7.50m` | Trunk inside `1×1`; canopy overhangs |
| `item_handheld` | Max extent | `0.25 – 1.20m` | `0.25 – 1.20m` | Socketed to `HandSocket.R` |

---

## 5. Authoring & Prompting Guidelines for Better-Quality Models

When generating concepts/meshes in **Meshy.ai** or authoring in **Blender**:

1. **Match Timber & Stone Proportions to `wood_wall`**:
   - Palisade wall stakes are roughly `0.10–0.18m` thick. Avoid ultra-thin slatted fences or toy-thick beams when designing matching buildings or towers.
2. **Design Door-to-Roof Ratios Before Generating**:
   - On a 1-story building, the doorway should occupy **~50–60%** of the total height (so a steep roof doesn't dwarf the hero once scaled by `ScaleAnchor_Door`).
   - On a watchtower, the ground floor + deck should sit around **~45–55%** of total height so the lookout canopy stays visibly roomy.
3. **Orient Front Features Consistently**:
   - Entrances, doors, stairs, and ladders face **Blender `-Y`** (exports to **glTF `+Z`**).
   - Keep the **main structural base square/rectangular** on integer `1m` cell multiples (`1×1`, `2×2`, `3×3`, `4×3`), letting stairs/ladders/porches extend naturally forward along `-Y` (`+Z`).
4. **Prevent Over-Shrinking in `optimize-assets.mjs`**:
   - Every model entry in `pipeline.config.json` includes `boundsCheck` (`heightRange`, `widthRange`, `depthRange`, `maxWidth`, `maxDepth`).
   - `optimize-assets.mjs` writes exact measured `bounds` (`width`, `height`, `depth`, `min`, `max`) into `manifest.json` and fails the build if an asset drifts outside range.

---

## 6. Checklist for Adding a New Model

1. Save raw `.blend` into `apps/palisade-web/assets/development/<category>/`.
2. Add `ScaleAnchor_<Feature>` and `OriginAnchor` empties (either manually in Blender or via a non-destructive `apps/palisade-web/blender/prep_<asset>.py` script like `prep_wood_tower.py`).
3. Add `stagingEntries` and `models` (including `boundsCheck`) to `apps/palisade-web/assets-src/pipeline.config.json`.
4. Run staging and optimization:
   ```bash
   yarn assets:palisade:stage --asset <id>
   yarn assets:palisade
   ```
5. Read `[STAGED]` output (total bounds + `wallBand(0.4..1.8m)` extents) and `manifest.json` `bounds` to populate `gridFootprint`, `dimensions`, and `edgeInsetMeters` in `libs/palisade-shared/src/building/structureSpec.ts` and `scaleArchetype` / `targetHeightMeters` in `libs/palisade-shared/src/assets/catalog.ts`.
6. Open **Developer Studio → Structure Viewer** (`/dev-studio/structure-viewer`) with **Hero + Fence** active (on by default) to confirm visual scale against the `1.70m` Hero, `1.90m` Wood Fence, `1m` grid footprint, and metric height ruler.
7. Run `manifestBounds.spec.ts` and place the structure beside `wood_wall` runs in **Playground** (`/dev-studio/playground`) to inspect seams in both 3/4 and 3rd-person cameras.
