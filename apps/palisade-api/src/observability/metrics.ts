import type { IntervalHistogram } from 'node:perf_hooks';
import {
  metrics,
  type Counter,
  type Histogram,
} from '@opentelemetry/api';

export type FlowFieldTrigger = 'match_start' | 'placed' | 'removed' | 'interacted' | 'other';
export type SimSubphase = 'ping' | 'mode_ai' | 'players' | 'combat';

export interface RoomMetricsSnapshot {
  players: number;
  npcs: number;
  structures: number;
  projectiles: number;
}

export interface AggregatedRoomCounts extends RoomMetricsSnapshot {
  rooms: number;
}

export type RoomMetricsSource = () => RoomMetricsSnapshot;

const METER_NAME = 'palisade-api';
const NS_TO_MS = 1e-6;

const roomSources = new Map<string, RoomMetricsSource>();
let eventLoopMonitor: IntervalHistogram | null = null;
let initialized = false;

let tickDurationHistogram: Histogram | null = null;
let subphaseDurationHistogram: Histogram | null = null;
let flowFieldRebuildHistogram: Histogram | null = null;
let tickOverrunCounter: Counter | null = null;
let commandHandledCounter: Counter | null = null;

// Pre-allocated low-cardinality attribute objects to avoid per-tick allocations.
const SUBPHASE_ATTRS: Record<SimSubphase, { phase: SimSubphase }> = {
  ping: { phase: 'ping' },
  mode_ai: { phase: 'mode_ai' },
  players: { phase: 'players' },
  combat: { phase: 'combat' },
};

const FLOW_TRIGGER_ATTRS: Record<FlowFieldTrigger, { trigger: FlowFieldTrigger }> = {
  match_start: { trigger: 'match_start' },
  placed: { trigger: 'placed' },
  removed: { trigger: 'removed' },
  interacted: { trigger: 'interacted' },
  other: { trigger: 'other' },
};

const commandAttrCache = new Map<string, { command: string }>();

function getCommandAttrs(command: string): { command: string } {
  let cached = commandAttrCache.get(command);
  if (!cached) {
    cached = { command };
    commandAttrCache.set(command, cached);
  }
  return cached;
}

/**
 * Registers a live entity-count callback for an active game room.
 */
export function registerRoomMetricsSource(roomId: string, source: RoomMetricsSource): void {
  roomSources.set(roomId, source);
}

/**
 * Removes a disposed game room from live entity-count aggregation.
 */
export function unregisterRoomMetricsSource(roomId: string): void {
  roomSources.delete(roomId);
}

/**
 * Clears all registered room metrics sources (primarily for tests).
 */
export function resetRoomMetricsSources(): void {
  roomSources.clear();
}

/**
 * Aggregates live room and entity counts across all registered rooms.
 */
export function getAggregatedRoomCounts(): AggregatedRoomCounts {
  let players = 0;
  let npcs = 0;
  let structures = 0;
  let projectiles = 0;

  for (const source of roomSources.values()) {
    const snap = source();
    players += snap.players;
    npcs += snap.npcs;
    structures += snap.structures;
    projectiles += snap.projectiles;
  }

  return {
    rooms: roomSources.size,
    players,
    npcs,
    structures,
    projectiles,
  };
}

/**
 * Attaches or clears the Node event-loop delay histogram used by observable gauges.
 */
export function setEventLoopMonitor(monitor: IntervalHistogram | null): void {
  eventLoopMonitor = monitor;
}

/**
 * Idempotently creates and registers all low-cardinality Palisade OpenTelemetry instruments.
 */
export function ensureMetricsInitialized(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  const meter = metrics.getMeter(METER_NAME);

  tickDurationHistogram = meter.createHistogram('palisade_sim_tick_duration_ms', {
    description: 'Authoritative server simulation tick duration in milliseconds',
    unit: 'ms',
  });
  subphaseDurationHistogram = meter.createHistogram('palisade_sim_subphase_duration_ms', {
    description: 'Duration of each simulation sub-phase in milliseconds',
    unit: 'ms',
  });
  flowFieldRebuildHistogram = meter.createHistogram('palisade_flow_field_rebuild_duration_ms', {
    description: 'Dual-pass flow-field rebuild duration in milliseconds',
    unit: 'ms',
  });
  tickOverrunCounter = meter.createCounter('palisade_sim_tick_overrun_total', {
    description: 'Count of simulation ticks exceeding the 50ms frame budget or 55ms delta threshold',
  });
  commandHandledCounter = meter.createCounter('palisade_command_handled_total', {
    description: 'Count of Colyseus client commands handled by the server',
  });

  const activeRoomsGauge = meter.createObservableGauge('palisade_active_rooms', {
    description: 'Number of active Colyseus game rooms',
  });
  const activePlayersGauge = meter.createObservableGauge('palisade_active_players', {
    description: 'Total connected players across active game rooms',
  });
  const activeNpcsGauge = meter.createObservableGauge('palisade_active_npcs', {
    description: 'Total NPCs across active game rooms',
  });
  const activeStructuresGauge = meter.createObservableGauge('palisade_active_structures', {
    description: 'Total structures across active game rooms',
  });
  const activeProjectilesGauge = meter.createObservableGauge('palisade_active_projectiles', {
    description: 'Total active projectiles across active game rooms',
  });
  const eventLoopLagGauge = meter.createObservableGauge('palisade_event_loop_lag_ms', {
    description: 'Node.js event-loop delay quantiles in milliseconds',
    unit: 'ms',
  });
  const heapUsedGauge = meter.createObservableGauge('palisade_process_heap_used_bytes', {
    description: 'Node.js V8 heap memory used in bytes',
    unit: 'By',
  });

  meter.addBatchObservableCallback(
    (result) => {
      const counts = getAggregatedRoomCounts();
      result.observe(activeRoomsGauge, counts.rooms);
      result.observe(activePlayersGauge, counts.players);
      result.observe(activeNpcsGauge, counts.npcs);
      result.observe(activeStructuresGauge, counts.structures);
      result.observe(activeProjectilesGauge, counts.projectiles);

      if (eventLoopMonitor) {
        result.observe(eventLoopLagGauge, eventLoopMonitor.percentile(50) * NS_TO_MS, {
          quantile: 'p50',
        });
        result.observe(eventLoopLagGauge, eventLoopMonitor.percentile(99) * NS_TO_MS, {
          quantile: 'p99',
        });
        eventLoopMonitor.reset();
      }

      result.observe(heapUsedGauge, process.memoryUsage().heapUsed);
    },
    [
      activeRoomsGauge,
      activePlayersGauge,
      activeNpcsGauge,
      activeStructuresGauge,
      activeProjectilesGauge,
      eventLoopLagGauge,
      heapUsedGauge,
    ]
  );
}

/**
 * Records total duration of a single simulation tick in milliseconds.
 */
export function recordTickDuration(durationMs: number): void {
  tickDurationHistogram?.record(durationMs);
}

/**
 * Records duration of a single simulation sub-phase in milliseconds.
 */
export function recordSubphaseDuration(phase: SimSubphase, durationMs: number): void {
  subphaseDurationHistogram?.record(durationMs, SUBPHASE_ATTRS[phase]);
}

/**
 * Increments the tick overrun counter.
 */
export function recordTickOverrun(): void {
  tickOverrunCounter?.add(1);
}

/**
 * Records duration of a dual-pass flow-field rebuild by trigger reason.
 */
export function recordFlowFieldRebuild(trigger: FlowFieldTrigger, durationMs: number): void {
  flowFieldRebuildHistogram?.record(durationMs, FLOW_TRIGGER_ATTRS[trigger]);
}

/**
 * Increments the handled client command counter.
 */
export function recordCommandHandled(command: string): void {
  commandHandledCounter?.add(1, getCommandAttrs(command));
}
