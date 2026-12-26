# UV Editor Map Layer

`UvEditorMapLayer` (`apps/palisade-web/src/engine/layers/UvEditorMapLayer.ts`) renders the shared ground plane modeled after Blender's UV Editor color grid. It is used identically by both multiplayer **Game** rooms and the client-side **Developer Studio → Playground** tool.

## Files

- `apps/palisade-web/src/engine/textures/uvGridTexture.ts` — Procedural HTML5 `<canvas>` generator producing a `THREE.CanvasTexture`.
- `apps/palisade-web/src/engine/layers/UvEditorMapLayer.ts` — Creates the flat ground plane mesh and subtle `1×1` unit grid overlay.

## Shared Configuration

Dimensions come directly from `UV_MAP_CONFIG` in `@average.dev/palisade-shared`:

- `size: 32` — World units across X and Z (`-16..+16`).
- `gridSubdivisions: 8` — Major tile divisions across the map.
- `tileSize: 4` — World units per major tile (`4×4` inner `1×1` checker squares).
- `textureSize: 1024` — Square resolution for the procedural canvas texture.

Because both `palisade-api` spawn math (`computePlayerSpawnPosition`) and `UvEditorMapLayer` read `UV_MAP_CONFIG`, player boxes always spawn cleanly inside the visible map bounds.

## Texture Details

The procedural texture draws a clean, neutral Blender-style UV checker grid without region tinting, labels, or side borders:

1. Alternating dark (`#202124`) and light (`#2f3136`) `1×1` world-unit checker squares across the `32×32` plane.
2. Subtle `1×1` unit cell lines and slightly stronger major grid lines every `4×4` world units.
3. `SRGBColorSpace` color encoding and `anisotropy = 8` for crisp glancing angles.

## Disposal

All created GPU resources (`CanvasTexture`, geometries, materials, and `GridHelper` internals) are tracked in a `disposables` array and disposed when the layer is removed or the engine shuts down.

## Future Replacement Path

When real medieval terrain maps are ready, a new `TerrainMapLayer` implementing `SceneLayer` can replace `UvEditorMapLayer` in Game mode while Developer Studio → Playground continues using `UvEditorMapLayer` for asset inspection.
