# Christmas Party: Adding a Minigame

Christmas Party is built so a new minigame touches a handful of files and nothing else. The server owns the
rules, the client owns the presentation, and everything shared (physics, layout, scoring) lives in one library.

## Responsibilities

| Layer | Package | Responsibility |
|---|---|---|
| Contract | `libs/christmas-party-shared` | ids/registries, messages, `GameEvent`s, deterministic physics, layout constants, scoring |
| Server | `apps/christmas-party-api` | authoritative rules, entities, eliminations/placements (`Minigame` interface) |
| Client | `apps/christmas-party-web` | rendering (R3F), HUD (Chakra DOM), effects + sounds from events |

## Steps

1. **Shared**: add the id to `MINIGAME_IDS` and an entry to `MINIGAME_REGISTRY` (`minigames.ts`). Put colliders/hazards/spawns in
   `layouts/<game>.ts` and export it from `layouts/index.ts`. Tournament order is the order of `MINIGAME_IDS`.
2. **Server**: implement `Minigame` in `apps/christmas-party-api/src/minigames/<id>/` and register it in `minigames/registry.ts`.
   Use `ctx.sim` (shared physics, pushes, separation), `addEntity` for synced objects, `ctx.emit` for `GameEvent`s, and return
   ordered placement groups from `getPlacements` (ties share a group). Do **not** touch phases, pause, scoring or lobby code.
3. **Client**: add a module in `apps/christmas-party-web/src/game/minigames/<id>/` implementing `ClientMinigameModule`
   (`Scene`, `camera`, `preloadAssets`) and register it in `game/minigames/registry.ts`. Add a HUD in `src/pages/party/hud/` and register it in
   `GameHud.tsx`.
4. **Assets**: add a builder script under `apps/christmas-party-web/blender/`, entries in `assets-src/pipeline.config.json`, and follow the
   `christmas-party-game-assets` skill.
5. **Events**: new `GameEvent` types need a line in `game/core/events/eventMap.ts` (sound and/or effect). New sounds go in `SOUND_REGISTRY`, new
   effects in `EFFECT_REGISTRY`.
6. **Tests**: layout sanity in the shared lib, rules in `PartyController.spec.ts`-style tests, and any pure client logic.

## Invariants

- Server state is authoritative; the client never decides outcomes.
- Visuals read layout constants from the shared lib so they cannot drift from server colliders.
- Players are never made `active = false` to mean "finished" in a race; use `progress`/anim instead (`active=false` means out of the round).
- Pause freezes the whole simulation for everyone and is handled by `PartyController`; minigames must only use `ctx.elapsed`/`ctx.sim.now`.
