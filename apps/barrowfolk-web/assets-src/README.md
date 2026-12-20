# Barrowfolk Asset Pipeline

Raw, unoptimized Blender `.glb` exports live in `assets-src/models/` and are **never** served directly by Vite or shipped in production builds.

## Commands

Run from the monorepo root:

```bash
yarn assets:barrowfolk
```

This runs `apps/barrowfolk-web/scripts/optimize-assets.mjs`, which:

1. Merges the character rig (`Brow_Draw.glb`), unmasked full-body `Base Character` (`BaseCharacter.glb`), `Sword` mesh (`Sword.glb`), and all 7 animation clips into a single deduplicated `Character.glb`.
2. Matches bone indices by name strictly against `Character_RIG`'s joint list (preventing bone/mesh name collisions such as `"Bow"` and Blender joint reordering issues).
3. Deduplicates/prunes unused data, resamples animation tracks, downscales textures to `1024px` WebP, and applies quantization + Meshopt compression.
4. Verifies required meshes, animations, full-body `Base Character` bounds, `Brow_Draw` `hand.L` quaternion integrity, WebP texture format/dimensions, and the file size budget.
5. Writes optimized assets and `manifest.json` to `apps/barrowfolk-web/public/assets/models/`.

## Adding New Assets

- **Character animations or gear pieces:** Drop the exported `.glb` into `assets-src/models/` and add an entry under `characterBundle.meshImports` or `characterBundle.animations` in `pipeline.config.json`.
- **Standalone props / weapons / environment models:** Drop the `.glb` into `assets-src/models/` and register it under `standaloneModels` in `pipeline.config.json` (each entry may optionally override `maxTextureSize`, `webpQuality`, `meshoptLevel`, or `sizeBudgetKb`).
