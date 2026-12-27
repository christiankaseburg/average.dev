# Palisade Architecture Documentation

This directory documents the architecture, layer boundaries, and runtime contracts of **Palisade**, a browser-based low-poly medieval survival game in the `average.dev` monorepo.

## System Overview

Palisade is split across three Nx projects with strict one-way dependencies:

```text
apps/palisade-web  ──►  libs/palisade-shared  ◄──  apps/palisade-api
  (React, Chakra UI,      (constants, types,         (Express + Colyseus
   pure Three.js)          spawn helpers)             authoritative server)
```

- **`libs/palisade-shared`** (`@average.dev/palisade-shared`): Single source of truth for map dimensions (`UV_MAP_CONFIG`), box dimensions/palette (`PLAYER_BOX_CONFIG`, `PLAYER_BOX_COLORS`), room constants (`PALISADE_ROOM_NAME`, `MAX_PLAYERS`), DTO types, and pure spawn/color/name helpers.
- **`apps/palisade-api`**: Colyseus + Express server handling room creation, listing (`GET /api/games`), health checks (`GET /api/health`), joining by shareable room ID, and automatic room destruction when the last player leaves.
- **`apps/palisade-web`**: Frontend application featuring Next.js-style page routing (`src/pages/**`), colocated page containers/presentational views/hooks (`src/pages/**/_components/`), shared components (`src/components/`), Chakra UI v3 theming, and a decoupled pure Three.js layered rendering engine (`src/engine/**`).

## Architectural Layers & Responsibilities

| Layer | Location | Responsibility | Coupling Rules |
| --- | --- | --- | --- |
| **App Shell** | `apps/palisade-web/src/app/App.tsx` | Root providers (`ChakraProvider`, `GameSessionProvider`, `BrowserRouter`) and `AppRouter` | Top-level application composition |
| **Router & Templates** | `apps/palisade-web/src/app/router/` | Route bindings (`router.tsx`) and layout shells (`templates/MenuTemplate`, `templates/ViewportTemplate`) | Owns route mapping & chrome via `<Outlet />` |
| **Pages & Colocated `_components`** | `apps/palisade-web/src/pages/**/_components/` | Page containers, `use*.ts` hooks (`useReducer`), and pure Chakra UI `*View.tsx` components | Containers/hooks own state & Colyseus; views accept props only |
| **Shared Components** | `apps/palisade-web/src/components/` | Reusable components shared across multiple pages (e.g., `PalisadeCanvas.tsx`) | Bridges React to pure engine/UI primitives |
| **3D Engine Core** | `apps/palisade-web/src/engine/core/` | Renderer, camera, `OrbitControls`, resize observer, RAF loop, layer registry | Pure Three.js; zero React or Colyseus imports |
| **3D Scene Layers** | `apps/palisade-web/src/engine/layers/` | Isolated rendering modules implementing `SceneLayer` (`init`, `update`, `dispose`) | Owns and disposes its own Three.js resources |
| **Networking** | `apps/palisade-web/src/network/`, `src/context/` | Colyseus SDK client, LAN-aware URL resolution, shared room session across routes | Consumes `@average.dev/palisade-shared` |
| **Backend Server** | `apps/palisade-api/src/` | Express HTTP API, Colyseus `PalisadeRoom`, `@colyseus/schema` state sync | Authoritative room lifecycle & disposal |

## Single-Topic Guides

- [Core Three.js Engine](./core.md) — `PalisadeEngine`, `SceneLayer`, `SceneContext`, lifecycle, and React integration.
- [Environment Layer](./environment-layer.md) — Sky backdrop, distance fog, lighting rig, and extension points.
- [UV Editor Map Layer](./uv-editor-map-layer.md) — Procedural Blender-style UV grid texture shared by Game and Developer Studio Playground.
- [Player Box Layer](./player-box-layer.md) — Dynamic entity syncing, diffing, disposal, and future rigged character path.
- [Building System & Scale Specification](./building-system.md) — Canonical 1m grid scale, AoE wall snapping, blue wireframe previews, reusable `BuildPalette`, and Colyseus structure sync.
- [Colyseus Networking](./colyseus-networking.md) — Room lifecycle, auto-destruction when empty, LAN resolution, and shareable links.

## Running with Nx

Palisade uses Nx task orchestration directly (no wrapper scripts in root `package.json`). Because `palisade-web:dev` declares a dependency on the continuous `palisade-api:dev` task, starting the web app starts both servers automatically:

```bash
yarn nx run palisade-web:dev
```

Common verification commands:

```bash
yarn nx run palisade-shared:test
yarn nx run palisade-api:test
yarn nx run palisade-web:test
yarn nx run-many -t lint,typecheck,build --projects=palisade-shared,palisade-api,palisade-web
```
