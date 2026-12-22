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
| Clips | Exactly: `Idle, Run, Jump, Fall, Push, Knocked, GetUp, Celebrate, Sad, LobbyWave` (30 fps; NLA track name = clip name) |
| Frosty tile | 1.9 × 0.5 × 1.9, origin at **top-centre** (top face at y=0). Matches `FROSTY_TILES` |
| Sweeper | origin at pivot base; arm along ±glTF Z, balls at ±4.2, centre y=0.6, radius 0.55 (`CANDY_SWEEPERS`) |
| Sliding present | 2.6 × 1.0 × 1.2 (x,y,z), origin bottom-centre (`CANDY_PRESENTS`) |
| Bumper snowman | radius ≈0.9, height ≈1.8 (`CANDY_BUMPERS`) |
| Arches | 10.8 m wide gate spanning X, origin bottom-centre |

The gameplay colliders come from `libs/christmas-party-shared/src/layouts`. **Visuals must match those constants.**

## 3. Triangle / size budgets (enforced by scripts)

Characters ≤ 2,800 tris (≤ 150 KB optimized) · tile ≤ 700 · sweeper ≤ 1,800 · bumper ≤ 1,400 · arches ≤ 1,800 ·
props ≤ 1,100 · decor ring ≤ 6,500 · whole scene ≤ ~60k tris on mobile.

## 4. Tiers (`assets/christmas_party_assets/`)

| Tier | Path | Git | Contents |
|---|---|---|---|
| development | `development/<group>/*_wip.blend` | ignored | raw builds straight from the Blender scripts |
| staging | `staging/<group>/*.blend` + `*.glb` (+ `characters/thumbnails/*.png`) | ignored | cleaned, game-ready `.blend` and exported `.glb` |
| production | `production/models/**` | committed | optimized `.glb`, thumbnails and `manifest.json` only (no `.blend`) |
| runtime | `apps/christmas-party-web/public/assets/models/**` | committed | mirror of production served by Vite |

Group the models in shared `.blend` files where it makes sense: `characters/Characters.blend` (all four characters,
shared rig/actions), `maps/FrostyTiles.blend`, `maps/CandyCaneDash.blend` (one `.blend` per map), `props/Props.blend`,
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
   missing animation clip, a missing skin, or a blown size budget.

## 6. Replacing a placeholder with a polished model

Export a `.glb` that honours the same **origin, orientation, scale, node/clip naming** contract into
`staging/<group>/<name>.glb` (or edit the `.blend` and re-export), then run `yarn nx optimize-assets christmas-party-web`.
The client resolves models by logical key from `manifest.json` (`character_santa`, `sweeper`, …), so **no code changes** are needed.
Add brand-new keys in `apps/christmas-party-web/assets-src/pipeline.config.json`.
