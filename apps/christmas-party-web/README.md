# christmas-party-web

React + three.js (R3F) client for **Christmas Party**. Talks to `christmas-party-api` (Colyseus) and shares types/physics/layouts through `@average.dev/christmas-party-shared`.

```bash
yarn nx dev christmas-party-web   # starts the API (2569) too, via dependsOn; web on 4202
yarn nx dev christmas-party-api   # API only
yarn nx run-many -t lint,typecheck,test -p christmas-party-web
yarn nx optimize-assets christmas-party-web   # staging .glb -> production + public/assets/models (cached)
```

## Render boundary

| three.js (R3F canvas, `src/game/**`) | Chakra UI DOM (`src/pages/**`, `src/ui/**`, `src/game/hud/**`) |
|---|---|
| World, characters, animation, in-world effects, name tags | Landing, lobby, pickers, results, HUD, pause overlay, toasts, touch controls |

Only one WebGL canvas exists at a time. Per-frame transforms never go through React state: they are read from `PartyStore.transforms` inside `useFrame`.

## Folder ownership / layout

```
src/
  app/App.tsx                     routes + providers (Chakra, PartyStore context)
  theme/                          Chakra system (Christmas theme, Fredoka)
  settings/settingsStore.ts       name, volumes, quality, touch override (done)
  network/colyseusClient.ts       Colyseus client, host/join/reconnect helpers (done)
  state/partyStore.ts             PartyStore: UI snapshot + transform buffers + actions (done)
  state/transformBuffer.ts        interpolation ring buffers (done)
  state/usePartyStore.ts          usePartySnapshot / usePartySelector / context (done)
  assets/assetManifest.ts         logical key -> URL (done)
  pages/landing, pages/party/**   DOM pages (lobby, results, pause overlay, HUD)
  ui/                             shared Chakra components
  game/                           everything rendered by three.js + input + audio + effects
    index.ts                      exports <GameView />
    core/ ...                     canvas, camera, input, prediction, avatars, effects, audio
    minigames/ ...                client minigame modules + registry
```

## Server contract (what the client can rely on)

- Room name: `ROOM_NAME` (`christmas_party`). `client.create(ROOM_NAME, {playerName, lobbyName})` makes you leader; `joinById(roomId, {playerName})` joins.
- State is `PartyState` (see `apps/christmas-party-api/src/rooms/schema/PartyState.ts`); the client reads it ONLY through `PartyStore` (snapshot + `transforms`).
- Phases: `lobby → loading → countdown → playing → round_results → (loading → … →) tournament_results → lobby`.
  - `loading`: client preloads assets for `currentMinigameId`, then calls `store.reportAssetsLoaded()`. Server proceeds when everyone reported or after 10s.
  - `countdown`: `phaseTimer` counts 3→0, then `playing`. Players are placed at spawns and frozen.
  - `playing`: `roundElapsed` counts up. Server sends `anim` per player.
  - `round_results`: `lastPlacements` + `scores` available. Single mode returns to lobby automatically after ~7s; tournament continues.
  - `tournament_results`: show podium from `scores`; server returns to lobby after ~12s (leader may call `returnToLobby()`).
- Pause: `snapshot.pause.paused` freezes the whole simulation for everyone. `pausedByName` says who. Only the pauser or the leader may resume. End Game = leader only (`store.endGame()`), returns everyone to lobby. Pause is only accepted during `countdown`/`playing`. `pause.resumeCountdown` > 0 means a 3-2-1 is running before play continues.
- Inputs: `store.sendInput({ seq: store.nextInputSeq(), moveX, moveZ, jump, push })` at 30 Hz and on change. Movement is world-space. **Both cameras look along −Z**, so W/up = −Z, D/right = +X; no camera-yaw rotation is needed today (keep a `cameraYaw` parameter in the input mapper for extensibility).
- Local prediction: run `stepPlayer` from the shared lib against the layout colliders, reconcile against the newest server sample for the local player (`transforms.latest('p:<sessionId>')`, includes `lastInputSeq`). While the local `anim` is `knocked`/`getup`, or the server position error is large (> 1.5 m), snap/follow the server.
- Transform ids in `store.transforms`: players `p:<sessionId>`, entities `e:<entityId>`. Render remote objects at `now - INTERPOLATION_DELAY`.
- Game events (`GameEvent` union) are delivered to `store.onGameEvent` listeners: map them to effects (`EffectRegistry`) and sounds (`SoundManager`).

### Minigame entities

| Minigame | Entity kind / ids | Meaning |
|---|---|---|
| frosty_tiles | `tile` / `tile_<row>_<col>` | `state`: `idle` \| `shaking` \| `falling` \| `gone`; `stateTimer` = seconds in state. Position is the tile centre (y = 0 top surface). Client animates shake/fall from state + timer. Tiles are `FROSTY_TILES.tileSize` squares. Eliminated if y < `killY`. |
| candy_cane_dash | `sweeper` / `sweeper_N` | `rotY` is the arm angle; model arm lies along ±Z with balls at ±`armLength`. Config in `CANDY_SWEEPERS`. |
| candy_cane_dash | `present` / `present_N` | `x` slides; z/size from `CANDY_PRESENTS`. |

Static course geometry (ground slabs, walls, bumpers, start/finish arches) comes from the layout data in the shared lib and is rendered procedurally by the client (with optional GLB dressing). The server uses the same colliders (`createFrostyColliders()` / `createCandyColliders()`).

## Asset contract (`public/assets/models/manifest.json`)

```json
{ "version": 1, "assets": { "character_santa": { "file": "characters/santa.glb", "type": "model" },
                            "thumb_santa": { "file": "thumbnails/santa.png", "type": "thumbnail" } } }
```

Logical keys (any may be missing → render a primitive placeholder; the game must always run):

- Characters (`CHARACTER_REGISTRY[id].modelKey`): `character_gingerbread|snowman|santa|grumpy`. ~1.2 m tall, origin at feet centre, facing **+Z**, one skinned mesh with a shared rig and animation clips named exactly: `Idle, Run, Jump, Fall, Push, Knocked, GetUp, Celebrate, Sad, LobbyWave`. Thumbnails: `thumb_<id>` (PNG).
- Frosty Tiles: `frosty_tile` (1.9×0.5×1.9, origin at top-centre), `frosty_lake` (large disc authored with its surface at y=0; the client places it at y≈-3.1), `frosty_decor` (surrounding scenery).
- Candy Cane Dash: `sweeper` (origin at pivot base; arm along ±Z with a ball at each end, ball centre y=0.6, radius 0.55, arm length 4.2), `sliding_present` (2.6×1.0×1.2, origin bottom-centre), `bumper_snowman` (radius 0.9, height 1.8), `start_arch`, `finish_arch` (10 m wide gate, origin bottom-centre).
- Props: `christmas_tree`, `present_stack`, `candy_cane`, `snow_pile`, `lamp_post`. FX: `star`, `snowflake`.

## Extension points

- New minigame: implement `ClientMinigameModule` in `src/game/minigames/<id>/` and register it in `src/game/minigames/registry.ts`.
- New sound: add a key to `SOUND_REGISTRY` (`file` optional, WebAudio `synth` fallback). New effect: add a component to `EFFECT_REGISTRY`. Map server events to them in `src/game/core/events/eventMap.ts`.
