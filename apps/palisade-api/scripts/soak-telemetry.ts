import { performance } from 'node:perf_hooks';
import {
  DEFAULT_GAME_MAP_ID,
  SIM_RATE_HZ,
} from '@average.dev/palisade-shared';
import { loadConfig } from '../src/config/env';
import {
  configureLogger,
  initTelemetry,
  logger,
  shutdownTelemetry,
  TickProfiler,
} from '../src/observability';
import { GameRoom } from '../src/rooms/GameRoom';

interface MockClient {
  sessionId: string;
  send: (type: string, payload?: unknown) => void;
  leave: () => void;
}

function createMockClient(sessionId: string): MockClient {
  return {
    sessionId,
    send: () => undefined,
    leave: () => undefined,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Standalone synthetic 20 Hz Survivor load generator for verifying local Grafana LGTM
 * ingestion (metrics, flow-field rebuild latency, slow-tick anomaly trace, and Loki logs).
 *
 * Usage:
 *   OTEL_ENABLED=true OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 \
 *     npx tsx apps/palisade-api/scripts/soak-telemetry.ts
 */
async function main(): Promise<void> {
  const config = loadConfig({
    ...process.env,
    OTEL_ENABLED: process.env.OTEL_ENABLED ?? 'true',
    OTEL_METRIC_EXPORT_INTERVAL_MS: process.env.OTEL_METRIC_EXPORT_INTERVAL_MS ?? '3000',
  });
  configureLogger(config.telemetry.logLevel);
  await initTelemetry(config.telemetry);

  const room = new GameRoom();
  const roomInternal = room as unknown as {
    roomId: string;
    clients: MockClient[];
    broadcast: (type: string, payload?: unknown) => void;
    setMetadata: (meta: unknown) => Promise<void>;
    disconnect: () => Promise<void>;
    setSimulationInterval: (cb: (dt: number) => void, delayMs: number) => void;
    setPatchRate: (ms: number) => void;
    stepSimulation: (deltaMs: number) => void;
    buildingController: {
      spawnStructure: (params: {
        structureId: string;
        x: number;
        z: number;
        rotationY: number;
        ownerSessionId: string;
      }) => { id: string; interactionState: string } | null;
    };
  };

  let simTickFn: ((dt: number) => void) | null = null;
  roomInternal.roomId = 'soak-room-1';
  roomInternal.clients = [];
  roomInternal.broadcast = () => undefined;
  roomInternal.setMetadata = async () => undefined;
  roomInternal.disconnect = async () => undefined;
  roomInternal.setSimulationInterval = (cb) => {
    simTickFn = cb;
  };
  roomInternal.setPatchRate = () => undefined;

  room.onCreate({
    gameName: 'Soak Telemetry Outpost',
    mapId: DEFAULT_GAME_MAP_ID,
    gameMode: 'survivor',
  });

  const players: MockClient[] = [];
  for (let i = 1; i <= 4; i += 1) {
    const client = createMockClient(`soak-player-${i}`);
    roomInternal.clients.push(client);
    players.push(client);
    room.onJoin(client as never, { playerName: `Defender ${i}` });
    const player = room.state.players.get(client.sessionId);
    if (player) {
      player.ready = true;
      player.hasChosenBuild = true;
    }
  }

  room.state.phase = 'playing';
  const modeCtx = room.getModeContext();
  const modeHandler = (room as unknown as { modeHandler: { onMatchStart: (c: unknown) => void; onEarlyStartWave: (c: unknown, id: string) => void; onStructureInteracted: (c: unknown, s: unknown) => void } }).modeHandler;
  modeHandler.onMatchStart(modeCtx);

  // Place ~120 palisade walls & gates around the perimeter to stress flow-field rebuilds.
  const gateCoords: Array<{ x: number; z: number; id: string }> = [];
  let placed = 0;
  for (let i = -15; i <= 14 && placed < 120; i += 1) {
    const ring: Array<[number, number]> = [
      [i, -15],
      [i, 15],
      [-15, i],
      [15, i],
    ];
    for (const [x, z] of ring) {
      if (placed >= 120) break;
      const isGate = x === 0 && (z === -15 || z === 15);
      const structure = roomInternal.buildingController.spawnStructure({
        structureId: isGate ? 'palisade_gate' : 'palisade_wall',
        x,
        z,
        rotationY: 0,
        ownerSessionId: 'soak-player-1',
      });
      if (structure && isGate) {
        gateCoords.push({ x, z, id: structure.id });
      }
      placed += 1;
    }
  }

  modeHandler.onEarlyStartWave(modeCtx, players[0].sessionId);

  const totalTicks = SIM_RATE_HZ * 8;
  const tickDeltaMs = 1000 / SIM_RATE_HZ;
  const extraProfiler = new TickProfiler({
    slowTickThresholdMs: config.telemetry.slowTickThresholdMs,
    roomId: roomInternal.roomId,
    gameMode: 'survivor',
    mapId: DEFAULT_GAME_MAP_ID,
  });

  logger.info(
    { event: 'soak.started', totalTicks, structures: room.state.structures.size },
    'Starting telemetry soak run'
  );

  for (let tick = 0; tick < totalTicks; tick += 1) {
    const start = performance.now();

    if (tick % 40 === 0 && gateCoords.length > 0) {
      const target = gateCoords[Math.floor(tick / 40) % gateCoords.length];
      const schema = room.state.structures.get(target.id);
      if (schema) {
        schema.interactionState = schema.interactionState === 'open' ? 'closed' : 'open';
        modeHandler.onStructureInteracted(modeCtx, schema);
      }
    }

    if (simTickFn) {
      simTickFn(tickDeltaMs);
    } else {
      roomInternal.stepSimulation(tickDeltaMs);
    }

    // Emit one intentional slow-tick anomaly halfway through so Tempo/Loki correlation is visible.
    if (tick === Math.floor(totalTicks / 2)) {
      extraProfiler.beginTick();
      extraProfiler.markSubphase('ping', 0.3);
      extraProfiler.markSubphase('mode_ai', 48.2);
      extraProfiler.markSubphase('players', 2.4);
      extraProfiler.markSubphase('combat', 4.1);
      extraProfiler.endTick(
        62,
        {
          players: room.state.players.size,
          npcs: room.state.npcs.size,
          structures: room.state.structures.size,
          projectiles: room.state.projectiles.size,
        },
        55.0
      );
    }

    const elapsed = performance.now() - start;
    const waitMs = Math.max(0, tickDeltaMs - elapsed);
    if (waitMs > 0) {
      await sleep(waitMs);
    }
  }

  logger.info(
    {
      event: 'soak.completed',
      ticks: totalTicks,
      npcs: room.state.npcs.size,
      structures: room.state.structures.size,
    },
    'Telemetry soak run completed; flushing exporters'
  );

  room.onDispose();
  await sleep(config.telemetry.metricExportIntervalMs + 1000);
  await shutdownTelemetry();
}

main().catch(async (error: unknown) => {
  logger.error({ err: error }, 'Soak telemetry script failed');
  await shutdownTelemetry();
  process.exit(1);
});
