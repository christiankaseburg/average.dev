# Performance Budgets & Game Limits

Machine-readable limits live in [`libs/palisade-shared/src/maps/limits.ts`](../../../../libs/palisade-shared/src/maps/limits.ts) (`MAP_GAME_LIMITS`) and are enforced by `validateMapDefinition()` and `PalisadeRoom`.

## Canonical Limits Table

| Dimension | Standard / Default | Hard Engine Ceiling | Rationale |
| --- | --- | --- | --- |
| **Playable Map Size** | **`80m × 80m`** (`6,400` 1m cells) | **`128m × 128m`** (`16,384` cells) | `80m` gives `~6.7s` run radius at `6 m/s` and outer forest past `34m` bow range; `>128m` needs chunked terrain streaming. |
| **Visual Outer Border** | `+28m` skirt (`136m × 136m` total) | `+32m` skirt | Frames camera horizons with cliffs & trees without expanding walkable bounds. |
| **Players per Room** | **`8`** (`MAX_PLAYERS = 8`) | **`12`** | `character_base` uses a 52-bone `SkinnedMesh` (`~3k tris`, ~8–12 draw calls/equipped player). 8 players = ~80 draw calls & smooth 20Hz Colyseus sync. |
| **Active Simultaneous NPCs** | **`32`** (Survivor cap) | **`48`** (wave queue cap) | Keeps 20Hz `NpcSchema` sync manageable (~32–40 KB/s) and CPU `AnimationMixer` skinning within 60fps laptop budget. Larger waves trickle-spawn from a queue. |
| **Placed Structures per Room** | `150` typical fort | **`250`** | Caps `buildStructureColliders()`, wall auto-tiling, and structure draw calls until structure instancing is introduced. |
| **Instanced Map Props + Resources** | `200–350` per map | **`600`** | Batched per `assetKey` into `THREE.InstancedMesh` so static map geometry stays `<= 25` draw calls. |
| **WebGL Draw Calls** | `<= 150` | **`200`** | Monitored via `renderer.info.render.calls`. |
| **Rendered Triangles** | `<= 120,000` | **`200,000`** | Monitored via `renderer.info.render.triangles`. |
| **Frame Time Target** | `<= 16.6ms` (`60 FPS`) | `<= 33.3ms` (`30 FPS` low-power) | Renderer caps `devicePixelRatio <= 2`. |

## Performance Debug Window (`F3`)

Press **`F3`** (or **`Shift+Alt+D`**, or click the Activity icon button in the top-right viewport toolbar) in either **Game Rooms** or **Developer Studio → Playground** to toggle the Performance Debug Window:

- **Hidden by default** and polls `engine.getDebugStats()` every `250ms` strictly while open (zero overhead during normal play).
- Displays **FPS / Avg / Max frame ms**, **Draw Calls** (with budget bar against `200`), **Triangles**, **Lines / Points**, **GPU Geometries / Textures / Shader Programs**, **Active Map & Size**, **Props / Resources / Instanced Batches**, **Players / Structures / NPCs / Projectiles**, and **Network Ping**.
- Includes quick **Grid** (`1m` build grid overlay) and **Colliders** (`CollisionDebugLayer` wireframes for playable boundary, map circles, cliffs, `noBuildZones`, and placed structures) toggles.

## Shadow Strategy for Large Maps

- On `uv_playground` (`<= 32m`), `EnvironmentLayer` uses a static `1024×1024` shadow map covering `±22m`.
- On larger terrain maps (`greek_wilderness` `80m+`), `EnvironmentLayer` switches automatically to a **texel-snapped player-centered `2048×2048` shadow map** (`±30m` frustum), keeping shadows crisp anywhere on the map without swimming or resizing shadow coverage across empty wilderness.
