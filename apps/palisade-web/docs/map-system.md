# Palisade Map System Architecture

This guide explains how **Palisade** defines, loads, renders, collides with, and networks multiple maps so future **Survivor** waves and a **Map Builder** tool plug directly into one shared contract.

## 1. System Overview

```text
libs/palisade-shared/src/maps/   ──►  apps/palisade-api   (PalisadeRoom, modes, collision, spawns)
  (MapDefinition JSON v1,        ──►  apps/palisade-web   (MapLayer, EnvironmentLayer, Playground, Lobby)
   MAP_OBJECT_CATALOG, limits)
```

- **Pure JSON Data Format (`*.map.json`)**: Every map is validated by `validateMapDefinition()` / `parseMapDefinitionJson()` in `@average.dev/palisade-shared`. Adding a new map requires zero engine code changes—export JSON in v1 format, register it in `libs/palisade-shared/src/maps/registry.ts`, and any Lobby/Playground selector picks it up automatically.
- **Default Maps**:
  - Multiplayer normal games default to **`greek_wilderness`** (`80m × 80m`, `survivor` mode).
  - Developer Studio → Playground defaults to **`uv_playground`** (`32m × 32m`, `sandbox` mode) and includes a **Map Selector** toolbar to load `greek_wilderness` or any future map live without tearing down WebGL.

## 2. Hybrid Terrain Ground (Grass & Dirt)

Outdoor maps use a **hybrid** approach combining the best of blended terrain and low-poly 3D props:

1. **Paintable `2m × 2m` Surface Grid (`ground.rows` + `ground.palette`)**:
   - Compact ASCII rows (e.g., `40 × 40` chars = `80m × 80m`) where each code maps to a terrain brush (`G` meadow grass, `D` wild dirt, `P` packed trail, `S` sunbaked limestone).
   - Trivial for a future Map Builder to paint (`grid[row][col] = 'D'`) and diff cleanly in Git.
2. **Smooth Procedural Blending (`terrainTextureGenerator.ts`)**:
   - Upsamples `ground.rows` onto a `1024×1024` `THREE.CanvasTexture` using bilinear interpolation + deterministic seeded FBM edge jitter so grass/dirt transitions look organic with **no tile seams** and **1 ground draw call**.
3. **Instanced 3D Ground Detail Props**:
   - Flat `stone_path_slab`, `grass_tuft`, `olive_shrub`, `ruin_pillar`, and `border_cliff` meshes are grouped by `assetKey` and rendered with `THREE.InstancedMesh`.
4. **Build Mode Grid Overlay**:
   - A faint `1m × 1m` grid helper (`Y = 0.015`) renders automatically only while Build Mode is active or the `F3` **Grid** debug toggle is enabled.

## 3. Biome Asset Packs & Asset Pipeline

Map assets are grouped by biome pack under the existing three-tier pipeline:

| Tier | Path | Tracked in Git? |
| --- | --- | --- |
| Development | `apps/palisade-web/assets/development/maps/<packId>/` | No |
| Staging | `apps/palisade-web/assets/staging/maps/<packId>/` | No |
| Production | `apps/palisade-web/assets/production/models/maps/<packId>/` | Yes |
| Public Mirror | `apps/palisade-web/public/assets/models/maps/<packId>/` | Yes |

### Commands

```bash
# Stage a single map pack (e.g. greek_wilderness)
yarn assets:palisade:stage -- --pack greek_wilderness

# Optimize all staged assets (WebP + Meshopt) and update manifest.json
yarn assets:palisade
```

### Blender MCP Starter Kit → Meshy.ai Drop-In Upgrades

Phase 1 created the 10 `greek_wilderness` props (`tree_olive`, `tree_pine`, `tree_stump`, `rock_boulder`, `stone_rubble`, `olive_shrub`, `grass_tuft`, `stone_path_slab`, `ruin_pillar`, `border_cliff`) using the live **Blender MCP server** (`apps/palisade-web/blender/build_greek_wilderness_kit.py`).

When replacing any prop with a **Nano Banana → Meshy.ai** asset later:
1. Generate multi-view concept images and convert to greyscale/textured `.blend` in Meshy.ai following [Model Sizing & Proportion Guide](./model-sizing-guide.md) (`1.70m` Hero, `1.90m` Wood Fence, bottom flush `Y = 0`).
2. Save over the matching `.blend` inside `apps/palisade-web/assets/development/maps/<packId>/`.
3. Re-run `yarn assets:palisade:stage -- --pack <packId> && yarn assets:palisade`. No map JSON or TypeScript changes required.

### Per-Map Preloading

Map assets set `preloadInMatch: false` inside `MAP_ASSETS`. `getRequiredMapAssetKeys(map)` collects every `assetKey` (including depleted `tree_stump` / `stone_rubble` variants) referenced by the active map so players only download assets needed for the map they are entering.

## 4. Shared Collision & Building Integration

`buildMapColliders(map, activeResources?)` produces one canonical collider set used identically on client and server:

- **Movement (`stepPlayerMovement` / `LocalPlayerPredictor`)**: Immovable `movementBoxes` (border cliffs, ruins) and `movementCircles` (trees, boulders, pillars) resolve **after** dynamic actor-vs-actor separation so players cannot push each other into trees or cliffs.
- **Projectiles & Melee LOS (`stepProjectileSimulation` / `resolveMeleeAttack`)**: `projectileBoxes` block shots behind solid boulders, trees, and cliffs; depleted stumps/rubble set `blocksProjectiles: false`.
- **1m × 1m Build System (`applyValidatedPlacements` / `useBuildMode`)**: `buildBlockerRanges` merges prop/resource footprints and `noBuildZones` (e.g., perimeter NPC spawn mouths) so both client wireframes and server validation reject invalid placements (`reason: 'blocked_by_map'`).

## 5. Colyseus State & Game Mode Architecture

- `PalisadeRoom.onCreate({ mapId, gameMode })` resolves the map, validates `gameMode` against `map.supportedModes`, caps `maxClients = Math.min(MAP_GAME_LIMITS.hardMaxPlayers, map.maxPlayers)`, and initializes a **`GameModeHandler`** (`SurvivorMode` or `SandboxMode`).
- `PalisadeState` syncs `mapId`, `gameMode`, `mapSize`, and `resources` (`MapSchema<ResourceNodeSchema>`).
- **Phase 2 Survivor Mode Hooks** attach cleanly inside `apps/palisade-api/src/modes/SurvivorMode.ts`: prep countdown timers, queued monster wave spawns (capped by `MAP_GAME_LIMITS.recommendedMaxActiveNpcs`), resource harvesting decrementing `ResourceNodeSchema.remaining`, and `StructureSchema` HP / destructible walls.

## 6. Top-Right 2D Minimap HUD

- `MinimapHud` (`apps/palisade-web/src/components/scene/MinimapHud.tsx`) renders in the top-right corner of `ViewportHud` (both Game Rooms and Playground) using `MinimapRenderer` (`src/engine/minimap/MinimapRenderer.ts`).
- Bakes the static map backdrop once per map change onto an offscreen canvas and stamps live players (with local camera view-cone & facing chevron), structures, resources, and alive NPCs at `20 Hz` directly onto the `<canvas>` ref (**`0` extra WebGL draw calls** and **zero per-tick React re-renders**).
- Toggle collapse/expand via its header button or the **`M`** hotkey.

