# Player Layer (`PlayerCharacterLayer` & Box Fallback)

`PlayerCharacterLayer` (`apps/palisade-web/src/engine/layers/PlayerCharacterLayer.ts`) renders every active player in both multiplayer Game rooms and Developer Studio Playground using the rigged low-poly medieval character (`character_settler`). If the GLB is not yet cached, it automatically renders the legacy `1×1×1` colored box fallback and upgrades in place once loading finishes.

## Responsibilities

- Owns a `THREE.Group` root node (`PlayerCharacterLayer`) added to the scene.
- Diffs `state.players` by `sessionId`:
  - **New player (model cached)**: Clones the character rig via `assetManager.instantiateAsset('character_settler')` (`SkeletonUtils.clone`), offsets the child model by `-PLAYER_BOX_CONFIG.yOffset` (`-0.5m`) so bare feet sit flush on `Y = 0` while `player.y` remains `0.5`, attaches a grounded heraldic color ring (`PlayerRing_<sessionId>`), and drives `ModelAnimationController` (`Idle`, `Move`, `Attack`).
  - **New player (fallback)**: Renders the `1×1×1` colored box with crisp edges and `+Z` visor, and subscribes to `assetManager` to upgrade seamlessly once the model arrives.
  - **Existing player**: Applies local predicted position directly (0ms latency) with damped rotation (`LOCAL_ROTATION_SPEED = 24`), exponentially interpolates remote players across frames (`REMOTE_INTERPOLATION_SPEED = 15`), and crossfades animation clips (`0.14s`) when `player.action` changes.
  - **Removed player**: Removes the group from the scene and disposes its `ModelAnimationController`, instance handle, and materials.

## Shared Animation Controller

`ModelAnimationController` (`apps/palisade-web/src/engine/animation/ModelAnimationController.ts`) is category-agnostic and reused across `PlayerCharacterLayer`, future NPC/Structure layers, and the Developer Studio `ModelPreviewEngine`.

## Testing

- `apps/palisade-web/src/engine/layers/PlayerCharacterLayer.spec.ts` covers box fallback, asynchronous upgrade to rigged models, grounding offset, remote interpolation, disconnect cleanup, and `dispose()`.
- `apps/palisade-web/src/engine/animation/ModelAnimationController.spec.ts` covers clip lookup, crossfading, looping, stop/reset, and finish events.
- Legacy `PlayerBoxLayer.ts` and `PlayerBoxLayer.spec.ts` remain covered as reference.
