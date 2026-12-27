# Colyseus Networking & Room Lifecycle

Palisade uses **Colyseus** (`0.17.x`) with `@colyseus/schema` (`4.x`) for multiplayer game rooms and real-time player/structure synchronization.

## Directional Protocol (`libs/palisade-shared/src/protocol.ts`)

All wire messages use directional prefixes and mapped payload types (`ClientCommandPayloads`, `ServerEventPayloads`):

| Channel | Constant | Wire Name | Payload / Purpose |
| --- | --- | --- | --- |
| **Client → Server** | `CLIENT_COMMANDS.PLAYER_INPUT` | `cmd:player:input` | `PlayerInputPayload` (`forward`, `backward`, `left`, `right`, `cameraYaw`, `aimRotationY?`, `seq`) |
| **Client → Server** | `CLIENT_COMMANDS.BUILD_PLACE` | `cmd:build:place` | `PlaceStructuresPayload` (validated against `CORE_STRUCTURES` only) |
| **Client → Server** | `CLIENT_COMMANDS.BUILD_REMOVE` | `cmd:build:remove` | `RemoveStructurePayload` (creator-only: `ownerSessionId === client.sessionId`) |
| **Client → Server** | `CLIENT_COMMANDS.CHAT_SEND` | `cmd:chat:send` | `ChatSendPayload` (`text`, sanitized and length-capped) |
| **Server → Client** | `SERVER_EVENTS.BUILD_REJECTED` | `evt:build:rejected` | `BuildRejectedEventPayload` (`reason`, `message`, `structureId?`) |
| **Server → All** | `SERVER_EVENTS.CHAT_MESSAGE` | `evt:chat:message` | `ChatMessageEventPayload` (player chat + join/leave system events) |
| **Server → All** | `PalisadeState` | `@colyseus/schema` | Persistent delta-synced `players` and `structures` maps |

**Rule of thumb**: persistent world state needed by late joiners lives in `PalisadeState` schemas; transient one-shot notifications and rejections use `SERVER_EVENTS`.

## Server Architecture (`apps/palisade-api`)

- **`src/config/env.ts`**: Loads runtime settings (`PORT=2570`, `HOST=0.0.0.0`, `CORS_ORIGIN`, `ENABLE_COLYSEUS_MONITOR`).
- **`src/server.ts`**: Exposes `GET /api/health`, `GET /api/games`, LAN-friendly dev CORS, and registers `palisade_game` with `.enableRealtimeListing()`.
- **`src/rooms/schema/PalisadeState.ts`**:
  - `PlayerSchema`: `sessionId`, `name`, `color`, `x`, `y`, `z`, `rotationY`, `vx`, `vz`, `action` (`'idle' | 'move'`), `lastInputSeq`, `joinOrder` (`uint16`), `connected`.
  - `StructureSchema`: `id`, `structureId`, `x`, `y`, `z`, `rotationY`, `ownerSessionId`, `createdAt`.
- **`src/rooms/PalisadeRoom.ts`**:
  - `autoDispose = true`, explicit `this.disconnect()` when `state.players.size === 0`.
  - Buffers incoming `cmd:player:input` packets per client in a bounded queue (`MAX_QUEUED_INPUTS_PER_PLAYER = 8`) and steps queued inputs sequentially within each 20Hz simulation tick so `lastInputSeq` matches simulated motion.
  - Validates `cmd:build:place` via shared `applyValidatedPlacements()` scoped strictly to `getCoreStructureDefinition` (`CORE_STRUCTURES`), rejecting sandbox structures (`disallowed_structure`), unknown IDs, out-of-bounds, and overlaps with `evt:build:rejected`.
  - Enforces creator-only removal in `cmd:build:remove`, emitting `evt:build:rejected` (`not_owner`, `not_found`, or `invalid_payload`) on rejected requests.

## Movement Sync Flow

- Client captures WASD via `KeyboardMovementInput` and sends `CLIENT_COMMANDS.PLAYER_INPUT` immediately on key change and at `SIM_RATE_HZ` (20Hz) while moving or turning the camera.
- `LocalPlayerPredictor` measures true elapsed timestamps between `recordSentInput()` calls when `dtSeconds` is omitted so rapid keydown sends do not double-count tick duration during reconciliation.
- `useGameRoom` dispatches incoming Colyseus snapshots directly to `viewport.dispatch({ type: 'world/playersSynced', players })` and `world/structuresSynced` so 20Hz movement patches never trigger React HUD re-renders.

## Client Lifecycle & Error Recovery (`apps/palisade-web`)

- **`src/config/env.ts`**: Derives HTTP/WebSocket URLs from `window.location.hostname` + port `2570` (`VITE_API_HTTP_URL`, `VITE_API_WS_URL`, `VITE_API_PORT` override if set).
- **`src/context/GameSessionContext.tsx`**: Preserves the active `Room` across `/game` → `/game/:roomId` navigation and closes any previous room when `setActiveRoom` replaces it.
- **`src/app/router/router.tsx`**: Calls `leaveActiveRoom()` immediately whenever navigation leaves `/game/:roomId` (treating any route exit, including browser Back, as leaving the room with no Back/Forward preservation).
- **`src/pages/game/_components/useGameLobby.ts`**: Leaves any orphaned room on mount and automatically clears the unreachable-server banner once a subsequent health/games poll recovers to `online` (while preserving form validation errors).
- **`src/pages/game/[roomId]/_components/useGameRoom.ts`**: Subscribes to `SERVER_EVENTS.BUILD_REJECTED` (forwarding to `engine.dispatch({ type: 'event/emitted', ... })` and surfacing a temporary non-blocking HUD status notice) as well as `room.onError` and `room.onLeave` so unexpected disconnects transition cleanly to the error view.
