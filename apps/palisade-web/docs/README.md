# Palisade Architecture Documentation

This directory documents the architecture, layer boundaries, and runtime contracts of **Palisade**, a browser-based low-poly medieval survival game in the `average.dev` monorepo.

## System Overview

Palisade is split across three Nx projects with strict one-way dependencies:

```text
apps/palisade-web  ──►  libs/palisade-shared  ◄──  apps/palisade-api
  (React, Chakra UI,      (constants, types,         (Express + Colyseus
   pure Three.js)          protocol, build math)      authoritative server)
```

- **`libs/palisade-shared`** (`@average.dev/palisade-shared`): Single source of truth for map dimensions (`UV_MAP_CONFIG`), box dimensions/palette (`PLAYER_BOX_CONFIG`, `PLAYER_BOX_COLORS`), room constants (`PALISADE_ROOM_NAME`, `MAX_PLAYERS`), directional protocol contracts (`CLIENT_COMMANDS`, `SERVER_EVENTS`), structure catalogs (`CORE_STRUCTURES`, `PLAYGROUND_STRUCTURES`), and pure spawn/movement/building helpers (`applyValidatedPlacements`).
- **`apps/palisade-api`**: Colyseus + Express server handling room creation, listing (`GET /api/games`), health checks (`GET /api/health`), joining by shareable room ID, authoritative movement simulation with per-tick input queuing, core-only structure validation, creator-only structure removal, and automatic room destruction when the last player leaves.
- **`apps/palisade-web`**: Frontend application featuring Next.js-style page routing (`src/pages/**`), colocated page containers/presentational views/hooks (`src/pages/**/_components/`), shared components (`src/components/`), `PalisadeViewportContext`, Chakra UI v3 theming, and a decoupled pure Three.js layered rendering engine (`src/engine/**`).

## Architectural Layers & Responsibilities

| Layer | Location | Responsibility | Coupling Rules |
| --- | --- | --- | --- |
| **App Shell** | `apps/palisade-web/src/app/App.tsx` | Root providers (`ChakraProvider`, `GameSessionProvider`, `BrowserRouter`) and `AppRouter` | Top-level application composition |
| **Router & Templates** | `apps/palisade-web/src/app/router/` | Route bindings (`router.tsx`) and layout shells (`templates/MenuTemplate`, `templates/ViewportTemplate`) | Owns route mapping & chrome via `<Outlet />` |
| **Pages & Colocated `_components`** | `apps/palisade-web/src/pages/**/_components/` | Page containers, `use*.ts` hooks (`useReducer`), and pure Chakra UI `*View.tsx` components | Containers/hooks own state & Colyseus; views accept HUD props only (`on*` grouped last) |
| **Shared Viewport & UI** | `apps/palisade-web/src/components/`, `src/context/PalisadeViewportContext.tsx` | `PalisadeCanvas` (mount host only), `ViewportHud` (shared crosshair/toolbar/palette/hint), `BuildPalette`, `useBuildMode` | Bridges React to `PalisadeEngine.dispatch()` & `useSyncExternalStore` without prop drilling |
| **3D Engine Core** | `apps/palisade-web/src/engine/core/` | Renderer, `CameraRig`, `LocalPlayerPredictor`, `EngineAction` command dispatcher, RAF loop, subscription-based layer registry | Pure Three.js; zero React or Colyseus imports |
| **3D Scene Layers** | `apps/palisade-web/src/engine/layers/` | Isolated rendering modules implementing `SceneLayer` (`subscribedStates`, `subscribedEvents`, `onStateChange`, `onEvent`, `onTick`, `pickStructure`) | Owns and disposes its own Three.js resources |
| **Networking & Session** | `apps/palisade-web/src/network/`, `src/context/GameSessionContext.tsx` | Colyseus SDK client, LAN-aware URL resolution, immediate room leave on route exit | Consumes `@average.dev/palisade-shared` |
| **Backend Server** | `apps/palisade-api/src/` | Express HTTP API, Colyseus `PalisadeRoom`, `@colyseus/schema` state sync | Authoritative room lifecycle, validation & disposal |

## Component Props Ordering Standard

Every component `*Props` interface, destructuring block, and JSX attribute list follows one consistent order:

1. **Data / Content / Config props** (`roomId`, `gameName`, `catalog`, `tools`, slots)
2. **UI State / Boolean flags** (`status`, `isBuildMode`, `isPointerLocked`, `error`)
3. **Callbacks (`on*`)** grouped together at the **bottom**

JSX call-site ordering is enforced via `react/jsx-sort-props` (`callbacksLast: true`, `noSortAlphabetically: true`, `reservedFirst: ['key', 'ref']`) in `apps/palisade-web/eslint.config.mjs`.

## Single-Topic Guides

- [Core Three.js Engine](./core.md) — `PalisadeEngine`, `EngineAction` dispatch, subscription-based `SceneLayer`, decoupled camera views, and `PalisadeViewportContext`.
- [Environment Layer](./environment-layer.md) — Sky backdrop, distance fog, lighting rig, and extension points.
- [Map System Architecture](./map-system.md) — Data-driven `MapDefinition` JSON v1 schema, hybrid grass/dirt terrain, `InstancedMesh` props, biome asset packs, and Colyseus integration.
- [Performance Budgets & Game Limits](./performance-and-limits.md) — Canonical `MAP_GAME_LIMITS`, `F3` Performance Debug Window, and shadow tracking strategy.
- [UV Editor Map Layer](./uv-editor-map-layer.md) — Procedural Blender-style UV grid reference map (now rendered via `MapLayer`).
- [Player Box Layer](./player-box-layer.md) — Dynamic entity syncing, diffing, disposal, and rigged character rendering.
- [Asset Pipeline & Creation Standards](./asset-pipeline.md) — Three-tier `development → staging → production` workflow, Blender/Meshy standards, and adding new models.
- [Model Sizing & Proportion Guide](./model-sizing-guide.md) — Canonical `1.70m` Hero + `1.90m` Wood Fence scale anchors, `ScaleAnchor_*` / `OriginAnchor` workflow, archetype table, and authoring rules.
- [Building System & Scale Specification](./building-system.md) — Canonical 1m grid scale, AoE wall snapping, `StructureMeshResourceCache`, structure picking/removal, and Colyseus sync.
- [Colyseus Networking](./colyseus-networking.md) — Directional `cmd:`/`evt:` protocol, creator-only removal, per-tick input queuing, room lifecycle, and error recovery.

## Running with Nx

Because `palisade-web:dev` declares a dependency on the continuous `palisade-api:dev` task, starting the web app starts both servers automatically:

```bash
yarn nx run palisade-web:dev
```

Common verification commands:

```bash
yarn nx run-many -t test,typecheck,lint --projects=palisade-shared,palisade-api,palisade-web
yarn nx run-many -t build --projects=palisade-api,palisade-web
```
