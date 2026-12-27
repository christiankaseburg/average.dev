# Player Box Layer

`PlayerBoxLayer` (`apps/palisade-web/src/engine/layers/PlayerBoxLayer.ts`) renders every active player as a grounded low-poly colored box (`1×1×1`) with crisp edge lines.

## Responsibilities

- Owns a `THREE.Group` root node (`PlayerBoxLayer`) added to the scene.
- Shares a single `BoxGeometry`, `EdgesGeometry`, and visor `BoxGeometry` across all player instances to minimize GPU memory and geometry allocation.
- Diffs `state.players` by `sessionId` on every `update()`:
  - **New player**: Creates a group containing a shadow-casting `Mesh`, `LineSegments` outline, and a forward-facing visor along `+Z` (`PlayerVisor_<sessionId>`), using `player.color` and highlighting the local player (`isLocal: true`) with a parchment-white accent (`#f4efe6`).
  - **Existing player**: Updates target position, facing `rotationY`, and material color in place without recreating meshes.
    - Local players apply predicted position directly for 0ms responsiveness with fast rotation smoothing.
    - Remote players exponentially interpolate both position and shortest-angle `rotationY` across frames (`dtSeconds > 0`) so 20Hz Colyseus updates glide smoothly.
  - **Removed player**: Removes the group from the scene and disposes its per-player `MeshStandardMaterial`s and `LineBasicMaterial`.

## Testing

`apps/palisade-web/src/engine/layers/PlayerBoxLayer.spec.ts` verifies adding multiple players, updating positions, removing disconnected players, and cleaning up the scene root on `dispose()`.

## Usage in Game vs. Playground

- **Game (`/game/:roomId`)**: `useGameRoom` maps Colyseus `PlayerSchema` entries to `RenderPlayerBox[]`.
- **Developer Studio → Playground (`/dev-studio`, `/dev-studio/playground`)**: `useDevStudio` builds local `RenderPlayerBox[]` entries using the exact same `computePlayerSpawnPosition` and `assignPlayerColor` helpers from `@average.dev/palisade-shared`.

## Future Extension

When rigged medieval characters replace boxes, keep the `sessionId`-keyed diffing contract and swap the mesh factory inside `createEntry()` (or introduce a `CharacterLayer` implementing `SceneLayer`).
