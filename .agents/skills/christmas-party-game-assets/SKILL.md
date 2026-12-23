---
name: christmas-party-game-assets
description: >
  Use this skill when creating, replacing or reviewing 3D assets for the Christmas Party game
  (christmas-party-web / christmas-party-api). Covers the playful Christmas low-poly style, scale and
  orientation conventions, the shared character rig and animation clip contract, triangle budgets,
  the Blender MCP workflow (no Meshy.ai), and the development → staging → production asset tiers.
---

# Christmas Party Asset Workflow

Assets for Christmas Party are **placeholders-first**: simple, readable, kid-friendly models that make the
game fun now and can be swapped for polished models later without code changes. Do **not** use Meshy.ai for
this game. Build everything with Blender through the **Blender MCP server** (`execute_blender_code`, `look`).

## 1. Style

- Chunky, rounded, flat-shaded low poly. Saturated, cheerful palette: cranberry red `#D7263D`, pine green
  `#1F7A45`, snow white `#F7FBFF`, ice blue `#9AD7F5`, gold `#FFC933`, gingerbread brown `#B8692A`, cocoa `#6B3F2A`.
- One flat Principled material per colour (no textures). Palette helpers live in
  `apps/christmas-party-web/blender/cp_common.py` (`get_material`) and `build_maps.palette()`.
- Silhouettes must read at game-camera distance on a phone: exaggerate heads, hats, scarves, bows.

## 2. Conventions

| Item | Standard |
|---|---|
| Units | 1 unit = 1 metre, Blender Z-up, exported Y-up |
| Characters | ~1.2 m body (hats up to ~1.5 m), origin at feet centre, **face Blender −Y** (glTF +Z) |
| Rig | One shared 8-bone rig per character: `root, hips, spine, head, arm.L, arm.R, leg.L, leg.R` (local X = world X) |
| Clips | Exactly: `Idle, Run, Jump, Fall, Push, Knocked, GetUp, Celebrate, Sad, LobbyWave` plus the 3 seated clips `Sit, SitSpin, SitCheer` (30 fps; NLA track name = clip name). Seated clips keep the feet-origin: `root` drops 0.2 m so the hips rest on the sleigh cushion, legs point forward (-Y), hands hold the reins. `Sit` = driving, `SitSpin` = spin-out, `SitCheer` = finish. Missing seated clips fall back to `Idle` in the client |
| Frosty tile | 1.9 × 0.5 × 1.9, origin at **top-centre** (top face at y=0). Matches `FROSTY_TILES` |
| Sweeper | origin at pivot base; arm along ±glTF Z, balls at ±4.2, centre y=0.6, radius 0.55 (`CANDY_SWEEPERS`) |
| Sliding present | 2.6 × 1.0 × 1.2 (x,y,z), origin bottom-centre (`CANDY_PRESENTS`) |
| Bumper snowman | radius ≈0.9, height ≈1.8 (`CANDY_BUMPERS`) |
| Arches | 10.8 m wide gate spanning X, origin bottom-centre |
| Sleigh (`vehicles/sleigh`) | ~1.75 wide × 1.2 tall × 4.4 long (incl. pole/yoke). Origin at the **runner-base centre** (z=0 = underside of the runners), **faces Blender -Y**. Child empties (glTF nodes): `Seat` = where a character's feet-origin goes (0, 0.3, 0.55 Blender = glTF (0, 0.55, -0.3)), `Harness` = ground point midway between the reindeer (0, -2.7, 0 Blender = glTF (0, 0, 2.7)) |
| Downhill sled (`vehicles/downhill_sled`) | ~1.4 wide × 0.85 tall × 2.6 long, no reindeer. Origin at runner-base centre (`z=0` underside), **faces Blender -Y**. Child empty `Seat` at `(0, 0.15, 0.42)` Blender = glTF `(0, 0.42, -0.15)` |
| Downhill pieces (`maps/jump_ramp`, `slalom_gate`, `snow_rock`) | `jump_ramp`: 5.5 × 7.0 × 1.8 wedge rising toward `-Y`, origin bottom-centre. `slalom_gate`: candy pole + pennant flag, origin bottom-centre. `snow_rock`: faceted boulder with snow cap, origin bottom-centre |
| Reindeer (`vehicles/reindeer`, `reindeer_lead`) | ~2.1 long × 2.5 tall (antlers) × 1.2 wide, origin at feet centre, **face -Y**, skinned. 8-bone rig `root, body, neck, head, leg.FL, leg.FR, leg.BL, leg.BR` (local X = world X). Clips: `Idle, Gallop, Dizzy, Cheer`. `reindeer_lead` has the same rig/clips plus a glowing red nose. Hitched at `Harness` ± 0.62 m in X (glTF x = ±0.62) |
| Race items / decor | `item_box`, `trap_present`, `snowball`, `candy_turbo`, `golden_bell`: origin at centre (`trap_present` bottom-centre). `sleigh_gate`: 16.4 m wide arch spanning X, origin bottom-centre, banner readable from -Y. `boost_pad`: 5×5 plate, chevrons point -Y, origin bottom-centre. `gingerbread_house`: door faces -Y, origin bottom-centre. `candy_fence`: 2 m segment along X, origin bottom-centre |

The gameplay colliders come from `libs/christmas-party-shared/src/layouts`. **Visuals must match those constants.**

## 3. Triangle / size budgets (enforced by scripts)

Characters ≤ 2,800 tris (≤ 150 KB optimized) · sleigh ≤ 1,800 (80 KB) · downhill_sled ≤ 1,500 (70 KB) · jump_ramp ≤ 600 (35 KB) · slalom_gate/snow_rock ≤ 400 (25 KB) · reindeer ≤ 1,600 (110 KB, skinned) · item_box ≤ 700 · trap/candy_turbo/boost_pad/candy_fence ≤ 300–400 · snowball ≤ 200 · golden_bell ≤ 500 · sleigh_gate ≤ 1,800 · gingerbread_house ≤ 1,100 · tile ≤ 700 · sweeper ≤ 1,800 · bumper ≤ 1,400 · arches ≤ 1,800 ·
props ≤ 1,100 · decor ring ≤ 6,500 · whole scene ≤ ~60k tris on mobile.

## 4. Tiers (`assets/christmas_party_assets/`)

| Tier | Path | Git | Contents |
|---|---|---|---|
| development | `development/<group>/*_wip.blend` | ignored | raw builds straight from the Blender scripts |
| staging | `staging/<group>/*.blend` + `*.glb` (+ `characters/thumbnails/*.png`) | ignored | cleaned, game-ready `.blend` and exported `.glb` |
| production | `production/models/**` | committed | optimized `.glb`, thumbnails and `manifest.json` only (no `.blend`) |
| runtime | `apps/christmas-party-web/public/assets/models/**` | committed | mirror of production served by Vite |

Group the models in shared `.blend` files where it makes sense: `characters/Characters.blend` (all five characters,
shared rig/actions), `maps/FrostyTiles.blend`, `maps/CandyCaneDash.blend`, `maps/SleighRace.blend`, `maps/DownhillSleigh.blend` (one `.blend` per map), `vehicles/Sleigh.blend`, `vehicles/DownhillSled.blend`, `props/Props.blend`,
`fx/Fx.blend`.

## 5. Blender MCP workflow

1. `get_scene_info` — the artist's session may have an unrelated file open (and unsaved). **Never save over it.**
   Every build script creates its own scene (`CP_*`) and writes files with `bpy.data.libraries.write`, leaving the
   open file untouched.
2. Run a builder through `execute_blender_code`:
   ```python
   import sys, importlib
   sys.path.insert(0, '<repo>/apps/christmas-party-web/blender')
   import cp_common, build_characters, build_maps, build_props
   for mod in (cp_common, build_characters, build_maps, build_props): importlib.reload(mod)
   build_characters.run()      # characters + thumbnails
   build_maps.run()            # Frosty Tiles + Candy Cane Dash pieces
   build_props.run()           # props + fx
   ```
3. Review with `look` (`mode: "angles"`, `shading: "material"`) and iterate on the Python script (it is the source of truth).
4. Optimize + publish: `yarn nx optimize-assets christmas-party-web` (staging → production → `public/assets/models`). The script fails on a
   missing animation clip, a missing skin, a missing required node (`Seat`/`Harness`) or a blown size budget.
   Per-model overrides live in `pipeline.config.json`: `requiredClips` on a model replaces the global clip list (reindeer: `Idle, Gallop, Dizzy, Cheer`), `requiredNodes` lists glTF nodes that must exist.

## 6. Replacing a placeholder with a polished model

Export a `.glb` that honours the same **origin, orientation, scale, node/clip naming** contract into
`staging/<group>/<name>.glb` (or edit the `.blend` and re-export), then run `yarn nx optimize-assets christmas-party-web`.
The client resolves models by logical key from `manifest.json` (`character_santa`, `sweeper`, …), so **no code changes** are needed.
Add brand-new keys in `apps/christmas-party-web/assets-src/pipeline.config.json`.
