# Palisade 3D Asset Pipeline & Creation Standards

This guide defines the three-tier 3D asset workflow, canonical scale and rig standards, and how to plug new **characters**, **NPCs**, **items**, and **structures** into **Palisade**. For detailed sizing rules, `ScaleAnchor_*` / `OriginAnchor` setup, and authoring tips for Meshy.ai/Blender, see [Model Sizing & Proportion Guide](./model-sizing-guide.md).

## Three-Tier Directory Layout

All source and optimized 3D assets live inside `apps/palisade-web/assets/`:

| Tier | Path | Git Tracked? | Contents |
| --- | --- | --- | --- |
| **Development** | `apps/palisade-web/assets/development/<category>/` | No (`.gitignore`) | Raw AI / Meshy.ai / Blender MCP `.blend` files and downloads |
| **Staging** | `apps/palisade-web/assets/staging/<category>/` | No (`.gitignore`) | Cleaned, decimated, rigged `.blend` files alongside raw exported `.glb` files |
| **Production** | `apps/palisade-web/assets/production/models/<category>/` | Yes | Final optimized Meshopt `.glb` files + `manifest.json` only |
| **Public Mirror** | `apps/palisade-web/public/assets/models/` | Yes | Exact mirror of Production served statically by Vite at `/assets/models/*` |

Categories: `characters/`, `npcs/`, `items/`, `structures/`.

## Canonical Creation Standards

| Standard | Specification |
| --- | --- |
| **Units & Axes** | `1.0 unit = 1.0 meter`, Three.js `Y-up`, forward facing **`+Z`** (Blender **`-Y`** with `export_yup=True`) |
| **Origin / Pivot** | Centered in `X/Z` at `(0, 0)`, bottom flush at **`Y = 0`** (`Blender Z = 0`) for characters, NPCs, and structures; grip or center for items |
| **Character Scale** | `~1.70m` tall (`~0.65m W × 0.35m D × 1.70m H`) |
| **NPC Scale** | Standard NPCs `1.6–1.8m` H; bosses `2.5–3.0m` H |
| **Item Scale** | Handheld items `0.25m – 1.2m` max extent |
| **Structure Grid** | `1m × 1m` grid (`WORLD_GRID_CONFIG`); `Wall` `1.5m` H, `Wood Wall` `1.9m` H (`1×1`), `Wood Tower` `5.5m` H (`3×3`, deck `2.8m`). Scale multi-part buildings uniformly via `ScaleAnchor_*` and `OriginAnchor` empties |
| **Rig & Sockets** | Humanoid rig (`root`, `hips`, `spine`, `chest`, `head`, `upper_arm.L/R`, `forearm.L/R`, `thigh.L/R`, `shin.L/R`, optional `hand.L/R` & `foot.L/R`), local bone `X` aligned to world `X`, plus `HandSocket.R` empty parented to `forearm.R` / `hand.R` |
| **Animation Clips** | NLA tracks at 30 fps named exactly: **`Idle`** (loop), **`Move`** (loop), **`Attack`** |
| **Materials** | Faceted low-poly (`flatShading: true`) for untextured Blender assets; `flatShading: false` with `autoSmoothDeg: 42` (`EDGE_SPLIT`) and UV-delimited decimation for normal-mapped Meshy.ai models. Editable materials are declared via `customizableMaterials` on `AssetDefinition` and applied generically via `ModelInstanceOverrides` passed into `AssetManager.instantiateAsset(key, overrides)`. Embedded textures compressed to WebP ≤ `1024px` (`512px` for repeating structures and `character_base`) |
| **Budgets** | Characters `<= 2,500 tris` (`<= 3,200` for sculpted normal-mapped bases) / `<= 350 KB`; NPCs `<= 1,500 tris` / `<= 500 KB`; Structures `<= 400 KB` (repeating walls `<= 1,400 tris`, towers `<= 4,000 tris`); Items `<= 500 tris` / `<= 150 KB` |

### Default Character (`character_base`)

- Source blend: `apps/palisade-web/assets/development/characters/base_character.blend` (kept intact).
- Rig/separation script: `apps/palisade-web/blender/rig_base_character.py` splits the loincloth into a separate **`BaseCharacter_Legs_Default`** mesh (`Character_Cloth`) under the 23-bone **`BaseCharacter_RIG`** alongside **`BaseCharacter_Body`** (`Character_Skin`, recessed pelvis core inside the wrap) for future swappable equipment slots (`cape`, `helm`, `body`, `legs`, `boots`, `gloves`, `hair`, `facial hair`).
- `character_base` is the single default player character (`DEFAULT_CHARACTER_ASSET_KEY`).
- Saved character customization lives in `src/preferences/characterPreferencesStore.ts` (decoupled from `useDevStudio`), and live edits in Character Viewer run through the generic `MaterialOverridesPreviewPlugin` on the model-agnostic `ModelPreviewEngine`.

### Modular Wooden Fortification Kit (`structures/`)

- Source Meshy `.blend` files live in `apps/palisade-web/assets/development/structures/` (`wood_wall.blend`, `wood_tower.blend`).
- `apps/palisade-web/blender/prep_wood_wall_kit.py` slices 3 clean modular source blends from `wood_wall.blend` (`wood_wall_straight_raw.blend`, `wood_wall_arm_raw.blend`, `wood_wall_post_raw.blend`) using `bisect_plane(use_fill=True)`.
- `apps/palisade-web/blender/prep_wood_tower.py` adds `ScaleAnchor_Deck` (flat deck floor) and `OriginAnchor` (ladder-free square shaft center) to produce `wood_tower_prepped.blend` without modifying `wood_tower.blend`.
- Registered in `STRUCTURE_ASSETS` (`preloadInMatch: true`): `wood_wall_straight`, `wood_wall_arm`, `wood_wall_post`, `wood_tower`.

## Commands (Run from Monorepo Root)

```bash
# Stage raw .blend assets from development -> staging (.blend + .glb)
yarn assets:palisade:stage

# Re-export .glb after manually editing a staged .blend (preserves rigs & NLA tracks)
yarn assets:palisade:export-staged

# Validate, optimize (WebP + Meshopt), generate manifest.json, and mirror to public/assets/models
yarn assets:palisade
```

## Adding a New Model

1. Place the raw `.blend` file in `apps/palisade-web/assets/development/<category>/` (or generate it via Blender MCP script into `development/` and `staging/`).
2. Add entries to `apps/palisade-web/assets-src/pipeline.config.json` (`stagingEntries` and `models`) specifying `key`, `category`, `budgetKb`, and any `requiredClips` / `requiredNodes`.
3. Register the logical key in `libs/palisade-shared/src/assets/catalog.ts` (`CHARACTER_ASSETS`, `NPC_ASSETS`, `ITEM_ASSETS`, or `STRUCTURE_ASSETS`). Set `preloadInMatch: true` for models required before entering a match.
4. Run `yarn assets:palisade:stage` (if coming from Meshy.ai/raw `.blend`) and `yarn assets:palisade`.
5. Inspect the model and animations in **Developer Studio → Character Viewer** (`/dev-studio/character-viewer`) or **Structure Viewer** (`/dev-studio/structure-viewer`).
