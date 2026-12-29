# Palisade 3D Asset Pipeline & Creation Standards

This guide defines the three-tier 3D asset workflow, canonical scale and rig standards, and how to plug new **characters**, **NPCs**, **items**, and **structures** into **Palisade**. For detailed sizing rules, `ScaleAnchor_*` / `OriginAnchor` setup, and authoring tips for Meshy.ai/Blender, see [Model Sizing & Proportion Guide](./model-sizing-guide.md).

## Three-Tier Directory Layout

All source and optimized 3D assets live inside `apps/palisade-web/assets/`:

| Tier | Path | Git Tracked? | Contents |
| --- | --- | --- | --- |
| **Development** | `apps/palisade-web/assets/development/<category>/` | No (`.gitignore`) | Raw AI / Meshy.ai / Blender MCP `.blend` files and downloads |
| **Staging** | `apps/palisade-web/assets/staging/<category>/` | No (`.gitignore`) | Cleaned, decimated, rigged `.blend` files alongside raw exported `.glb` files |
| **Production (Public)** | `apps/palisade-web/public/assets/models/<category>/` | Yes | Single tracked output: final optimized Meshopt `.glb` files + `manifest.json` served statically by Vite at `/assets/models/*` |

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
| **Rig & Sockets** | 52-bone Meshy Mixamo rig (`SmartRigArmature`, `mixamorig:*`), baked to exact `1.70m` (`scale = 1.0`), 7 cullable body regions, and 12 canonical bone-parented world-aligned sockets (`HairSocket`, `FacialHairSocket`, `HelmSocket`, `CapeSocket`, `BackSocket`, `BodySocket`, `WaistSocket`, `HandSocket.R`, `HandSocket.L`, `ShieldSocket.L`, `BootSocket.L`, `BootSocket.R`) |
| **Animation Clips** | NLA tracks at 30 fps named exactly: **`Idle`** (loop), **`Walk`** (loop), **`Run`** (loop), **`Attack_Punch_1`** (one-shot jab), **`Attack_Punch_2`** (one-shot cross) |
| **Materials** | Faceted low-poly (`flatShading: true`) for untextured Blender assets; `flatShading: false` with `autoSmoothDeg: 42` (`EDGE_SPLIT`) and UV-delimited decimation for normal-mapped Meshy.ai models. Editable materials are declared via `customizableMaterials` on `AssetDefinition` and applied generically via `ModelInstanceOverrides` passed into `AssetManager.instantiateAsset(key, overrides)`. Embedded textures compressed to WebP ≤ `1024px` (`512px` for repeating structures and `character_base`) |
| **Budgets** | Characters `<= 2,500 tris` (`<= 3,200` for sculpted normal-mapped bases) / `<= 350 KB`; NPCs `<= 1,500 tris` / `<= 500 KB`; Structures `<= 400 KB` (repeating walls `<= 1,400 tris`, towers `<= 4,000 tris`); Items `<= 500 tris` / `<= 150 KB` |

### Default Character (`character_base`)

- Source GLBs:
  - `apps/palisade-web/assets/development/characters/base_character_updated.glb` (52-bone Meshy `SmartRigArmature`, 3,000 tris, `Idle_12` / `Walking` / `Running` @ 30 fps)
  - `apps/palisade-web/assets/development/characters/base_character_punches_raw.glb` (`Left_Jab_from_Guard` + `Right_Jab_from_Guard` @ 30 fps from Meshy API)
  - `apps/palisade-web/assets/development/characters/base_character_weapons_raw.glb` (`action_ids: [219, 97, 240, 224, 225]` @ 30 fps, Meshy animation task **`01a2be4f-65a3-7685-b28b-72008e99e4ec`**)
  - `apps/palisade-web/assets/development/characters/base_character_sword_combos_raw.glb` (`action_ids: [92, 199, 202, 241]` @ 30 fps, Meshy animation task **`01a2be61-0d2f-703d-bb35-15deeaddcbcc`**)
  - Reusable Meshy API `rig_task_id`: **`01a2be20-7e81-7159-96d3-2326c7ac9944`** (use with `meshy_animate` for future 3-credit weapon/action clips without re-rigging).
- Rig/segmentation script: `apps/palisade-web/blender/rig_base_character.py` bakes exact `1.70m` scale (`scale = 1.0` on all nodes/sockets), splits the body into **7 cullable anatomical region meshes** (`BaseCharacter_Head`, `BaseCharacter_Torso`, `BaseCharacter_Hands`, `BaseCharacter_Pelvis`, `BaseCharacter_UpperLegs`, `BaseCharacter_Feet` on `Character_Skin`, plus `BaseCharacter_Legs_Default` on `Character_Cloth`), attaches all **12 canonical sockets**, retargets both punch clips with clenched boxing fists, and exports `Idle`, `Walk`, `Run`, `Attack_Punch_1`, `Attack_Punch_2`.
- Cosmetics & test gear scripts (`apps/palisade-web/blender/`):
  - `build_character_cosmetics.py`: generates `hair_short_crop`, `hair_swept_warrior`, `hair_topknot`, `facial_hair_moustache` (sharing `Character_Hair` so Hair Color tints hair + moustache together).
  - `build_character_gear.py`: generates 5 rigid socket items (`gear_helm_iron`, `gear_cape_cloak`, `gear_belt_leather`, `weapon_sword_iron`, `weapon_bow_wood`) and 4 shared-skeleton skinned armor items (`gear_body_tunic`, `gear_legs_trousers`, `gear_boots_leather`, `gear_gloves_leather`).
- **Zero-z-fighting / performance rule**: Equipping skinned gear binds directly to `character_base`'s live `THREE.Skeleton` (1 `AnimationMixer` per character) and sets covered `BaseCharacter_*` meshes to `visible = false` (e.g. `legs` hides `BaseCharacter_Legs_Default` + `Pelvis` + `UpperLegs`, `helm` hides `hair`).
- Saved character customization (skin, subligaculum, hair color, hairstyle, facial hair) lives in `src/preferences/characterPreferencesStore.ts` and previews live inside Character Viewer via `MaterialOverridesPreviewPlugin`, `CharacterEquipmentPreviewPlugin`, and `SocketGizmoPreviewPlugin`.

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

## Add a New NPC, Weapon, or Structure in 3 Steps

1. **Author & Stage**: Place the raw `.blend` in `apps/palisade-web/assets/development/<category>/` (or generate via Blender script directly into `staging/<category>/<key>.glb`, e.g. `build_character_gear.py -- --only weapon_bow_fire`). All Blender scripts resolve `REPO_ROOT` dynamically relative to their file path.
2. **Configure & Register**:
   - Add an entry in `apps/palisade-web/assets-src/pipeline.config.json` (`models`, plus `stagingEntries` if staging from a `.blend`) with `key`, `category`, `budgetKb`, `boundsCheck`, and any `requiredClips` / `requiredNodes`.
   - Register the matching key in `libs/palisade-shared/src/assets/catalog.ts` (`CHARACTER_ASSETS`, `NPC_ASSETS`, `ITEM_ASSETS`, `STRUCTURE_ASSETS`, or `MAP_ASSETS`). Set `preloadInMatch: true` if needed before match start.
3. **Optimize & Verify**:
   - Run `yarn assets:palisade` to write optimized Meshopt `.glb` files and `manifest.json` directly to `apps/palisade-web/public/assets/models/`.
   - Run `yarn nx test palisade-web` — `manifestBounds.spec.ts` automatically verifies 1:1 parity between `ASSET_CATALOG`, `manifest.json`, categories, positive bounds, and `expectedAnimations`.
   - Inspect in **Developer Studio** (`/dev-studio/character-viewer`, `/dev-studio/npc-viewer`, or `/dev-studio/structure-viewer`).
