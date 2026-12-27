# Colyseus Networking & Room Lifecycle

Palisade uses **Colyseus** (`0.17.x`) with `@colyseus/schema` (`4.x`) for multiplayer game rooms and real-time player state synchronization.

## Server Architecture (`apps/palisade-api`)

- **`src/config/env.ts`**: Loads runtime settings (`PORT=2570`, `HOST=0.0.0.0`, `CORS_ORIGIN`, `ENABLE_COLYSEUS_MONITOR`).
- **`src/server.ts`**:
  - Exposes `GET /api/health` returning server status.
  - Exposes `GET /api/games` querying `matchMaker.query({ name: PALISADE_ROOM_NAME })` for active rooms with `clients > 0`.
  - Enables LAN-friendly CORS in development (`localhost`, `127.0.0.1`, `192.168.*`, `10.*`, `172.16-31.*`, `*.local`) so phones on the same Wi-Fi network can connect.
  - Defines the `palisade_game` room with `.enableRealtimeListing()`.
- **`src/rooms/schema/PalisadeState.ts`**:
  - `PlayerSchema`: `sessionId`, `name`, `color`, `x`, `y`, `z`, `rotationY`, `vx`, `vz`, `action` (`'idle' | 'move'`), `lastInputSeq`, `joinOrder`, `connected`.
  - `PalisadeState`: `gameName`, `hostSessionId`, `createdAt`, `players` (`MapSchema<PlayerSchema>`).
- **`src/rooms/PalisadeRoom.ts`**:
  - `autoDispose = true` ensures Colyseus destroys empty rooms automatically.
  - `onCreate`: Initializes `PalisadeState`, sanitizes `gameName`, sets room metadata, registers `onMessage('player_input')` using `sanitizePlayerInput()`, and starts a 20Hz `setSimulationInterval` executing the shared `stepPlayerMovement()` helper.
  - `onJoin`: Assigns `joinOrder`, deterministic spawn via `computePlayerSpawnPosition()`, heraldic color via `assignPlayerColor()`, initializes movement fields and input entry, and sets `hostSessionId` for the first player.
  - `onLeave`: Deletes the player and their stored input from `state.players` / `playerInputs`, reassigns `hostSessionId` if the host left while others remain, refreshes metadata, and explicitly calls `this.disconnect()` if `state.players.size === 0` so the room is destroyed immediately when all players leave.

## Movement Sync Flow

- Client captures WASD via `KeyboardMovementInput` and sends `PALISADE_MESSAGES.PLAYER_INPUT` (`{ forward, backward, left, right, cameraYaw, aimRotationY?, seq }`) immediately on key change and at `SIM_RATE_HZ` (20Hz) while moving or turning the camera. In OTS mode, `aimRotationY` keeps the player facing camera downrange across idle, strafing, and backing up.
- Client predicts local motion at display refresh rate inside `PalisadeEngine` using `LocalPlayerPredictor` and the shared `stepPlayerMovement()`.
- `useGameRoom` pushes incoming Colyseus state snapshots directly to `engine.setWorldState()` so 20Hz movement patches do not trigger React HUD re-renders; React state only updates on roster/metadata changes.

## Client Architecture (`apps/palisade-web`)

- **`src/config/env.ts`**: Derives HTTP and WebSocket URLs from `window.location.hostname` + port `2570` (`VITE_API_HTTP_URL`, `VITE_API_WS_URL`, and `VITE_API_PORT` override if set). Opening `http://<LAN-IP>:4203` on a phone automatically connects to `http://<LAN-IP>:2570` and `ws://<LAN-IP>:2570`.
- **`src/network/colyseusClient.ts`**: Wraps the `@colyseus/sdk` `Client`, HTTP helpers (`fetchServerHealth`, `fetchActiveGames`), `createPalisadeGame`, `joinPalisadeGameById`, and `extractRoomIdFromInput` (accepts either a raw room code or a full pasted `/game/<roomId>` invite URL).
- **`src/context/GameSessionContext.tsx`**: Preserves the active `Room` object across navigation from `/game` to `/game/:roomId` so creating a room does not immediately disconnect and rejoin.

## Shareable Link Flow

1. User opens **`/game`** and clicks **Create Game**.
2. `useGameLobby` calls `createPalisadeGame()`, stores the returned `Room` in `GameSessionContext`, and navigates to **`/game/:roomId`**.
3. `useGameRoom` consumes that active room and displays the full invite URL (`${window.location.origin}/game/${roomId}`) with a **Copy Link** button (including an `execCommand('copy')` fallback for non-HTTPS LAN URLs on mobile).
4. A second player opens the shared link directly (e.g., on a phone on the same Wi-Fi). `useGameRoom` joins the room via `joinPalisadeGameById(roomId)`, and both players immediately see both colored boxes on the shared UV editor map.
5. When both players leave or close their tabs, `PalisadeRoom` destroys the room and it disappears from `GET /api/games`.
