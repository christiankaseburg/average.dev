# Player Character Layer (`PlayerCharacterLayer`)

`PlayerCharacterLayer` (`apps/palisade-web/src/engine/layers/PlayerCharacterLayer.ts`) renders every active player in both multiplayer Game rooms and Developer Studio Playground using rigged character models (`DEFAULT_CHARACTER_ASSET_KEY` / `character_base` by default). The legacy `PlayerBoxLayer` and box fallback have been removed.

## Responsibilities

- Owns a `THREE.Group` root node (`PlayerCharacterLayer`) added to the scene.
- Resolves each player's character appearance directly inside the layer using `DEFAULT_CHARACTER_ASSET_KEY` (`character_base`):
  - `materialColors` = `resolveSlotMaterialColors(getAssetDefinition(this.assetKey), { skin: player.skinTone, subligaculum: player.subligaculumColor }, baseColors)` where `baseColors` comes from `getSavedCharacterOverrides()` (`src/preferences/characterPreferencesStore.ts`) for local players.
- Diffs `state.players` (`RenderPlayerCharacter[]`) by `sessionId`:
  - **New player (model cached)**: Clones the character rig via `assetManager.instantiateAsset(assetKey, { materialColors })`, offsets the child model by `-PLAYER_BOX_CONFIG.yOffset` (`-0.5m`) so bare feet sit flush on `Y = 0` while `player.y` remains `0.5`, attaches a grounded heraldic color ring (`PlayerRing_<sessionId>`), and drives `ModelAnimationController` (`Idle`, `Move`, `Attack`).
  - **New player (model still loading)**: Defers spawning until the asset finishes loading in `assetManager`, then mounts the rigged character cleanly at the player's latest transform/action.
  - **Existing player**: Applies local predicted position directly (0ms latency) with damped rotation (`LOCAL_ROTATION_SPEED = 24`), exponentially interpolates remote players across frames (`REMOTE_INTERPOLATION_SPEED = 15`), updates cloned materials via `applyModelOverrides()` when resolved overrides change (or swaps the model if `assetKey` changes), and crossfades animation clips (`0.14s`) when `player.action` changes.
  - **Removed player**: Removes the group from the scene and disposes its `ModelAnimationController`, instance handle (including per-instance cloned override materials), and ring material.

## Shared Animation Controller

`ModelAnimationController` (`apps/palisade-web/src/engine/animation/ModelAnimationController.ts`) is category-agnostic and reused across `PlayerCharacterLayer`, future NPC/Structure layers, and the Developer Studio `ModelPreviewEngine`.

## Testing

- `apps/palisade-web/src/engine/layers/PlayerCharacterLayer.spec.ts` covers deferred spawn while loading (no legacy box fallback), local saved character spec resolution, explicit `skinTone` / `subligaculumColor` overrides and live updates, grounding offset, remote interpolation, disconnect cleanup, and `dispose()`.
- `apps/palisade-web/src/assets/modelOverrides.spec.ts` covers exact material-name cloning, deduplication, revert on key removal, deterministic serialization, and disposal.
- `apps/palisade-web/src/engine/animation/ModelAnimationController.spec.ts` covers clip lookup, crossfading, looping, stop/reset, and finish events.
