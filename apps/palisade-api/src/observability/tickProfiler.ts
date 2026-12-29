import { performance } from 'node:perf_hooks';
import { context, trace } from '@opentelemetry/api';
import { logger } from './logger';
import {
  recordSubphaseDuration,
  recordTickDuration,
  recordTickOverrun,
  type RoomMetricsSnapshot,
  type SimSubphase,
} from './metrics';

const TRACER_NAME = 'palisade-api';
const OVERRUN_DELTA_THRESHOLD_MS = 55;
const OVERRUN_TOTAL_THRESHOLD_MS = 50;

export interface TickProfilerOptions {
  slowTickThresholdMs?: number;
  roomId?: string;
  gameMode?: string;
  mapId?: string;
}

/**
 * Low-overhead, allocation-free simulation tick profiler for Colyseus rooms.
 * Always records low-cardinality histograms and overrun counters, and emits a
 * single anomaly span (`palisade.sim.slow_tick`) + correlated warning log ONLY
 * when a tick exceeds `slowTickThresholdMs`.
 */
export class TickProfiler {
  private readonly slowTickThresholdMs: number;
  private roomId: string;
  private gameMode: string;
  private mapId: string;

  private tickStartMs = 0;
  private subphaseStartMs = 0;
  private pingMs = 0;
  private modeAiMs = 0;
  private playersMs = 0;
  private combatMs = 0;

  constructor(options: TickProfilerOptions = {}) {
    this.slowTickThresholdMs = options.slowTickThresholdMs ?? 20;
    this.roomId = options.roomId ?? '';
    this.gameMode = options.gameMode ?? '';
    this.mapId = options.mapId ?? '';
  }

  setRoomContext(roomId: string, gameMode: string, mapId: string): void {
    this.roomId = roomId;
    this.gameMode = gameMode;
    this.mapId = mapId;
  }

  beginTick(): void {
    this.tickStartMs = performance.now();
    this.pingMs = 0;
    this.modeAiMs = 0;
    this.playersMs = 0;
    this.combatMs = 0;
  }

  beginSubphase(): void {
    this.subphaseStartMs = performance.now();
  }

  endSubphase(phase: SimSubphase): number {
    const durationMs = Math.max(0, performance.now() - this.subphaseStartMs);
    this.markSubphase(phase, durationMs);
    return durationMs;
  }

  markSubphase(phase: SimSubphase, durationMs: number): void {
    switch (phase) {
      case 'ping':
        this.pingMs = durationMs;
        break;
      case 'mode_ai':
        this.modeAiMs = durationMs;
        break;
      case 'players':
        this.playersMs = durationMs;
        break;
      case 'combat':
        this.combatMs = durationMs;
        break;
    }
  }

  endTick(
    deltaMs: number,
    entities: RoomMetricsSnapshot,
    totalDurationOverrideMs?: number
  ): number {
    const totalMs =
      totalDurationOverrideMs !== undefined
        ? totalDurationOverrideMs
        : Math.max(0, performance.now() - this.tickStartMs);

    recordTickDuration(totalMs);
    recordSubphaseDuration('ping', this.pingMs);
    recordSubphaseDuration('mode_ai', this.modeAiMs);
    recordSubphaseDuration('players', this.playersMs);
    recordSubphaseDuration('combat', this.combatMs);

    if (deltaMs > OVERRUN_DELTA_THRESHOLD_MS || totalMs > OVERRUN_TOTAL_THRESHOLD_MS) {
      recordTickOverrun();
    }

    if (totalMs > this.slowTickThresholdMs) {
      this.emitSlowTickSpan(deltaMs, totalMs, entities);
    }

    return totalMs;
  }

  private emitSlowTickSpan(
    deltaMs: number,
    totalMs: number,
    entities: RoomMetricsSnapshot
  ): void {
    const tracer = trace.getTracer(TRACER_NAME);
    const span = tracer.startSpan('palisade.sim.slow_tick', {
      attributes: {
        'room.id': this.roomId,
        'game.mode': this.gameMode,
        'map.id': this.mapId,
        'tick.delta_ms': deltaMs,
        'tick.total_ms': totalMs,
        'tick.ping_ms': this.pingMs,
        'tick.mode_ai_ms': this.modeAiMs,
        'tick.players_ms': this.playersMs,
        'tick.combat_ms': this.combatMs,
        'entities.players': entities.players,
        'entities.npcs': entities.npcs,
        'entities.structures': entities.structures,
        'entities.projectiles': entities.projectiles,
      },
    });

    context.with(trace.setSpan(context.active(), span), () => {
      logger.warn(
        {
          event: 'sim.slow_tick',
          roomId: this.roomId,
          gameMode: this.gameMode,
          mapId: this.mapId,
          deltaMs: Number(deltaMs.toFixed(2)),
          totalMs: Number(totalMs.toFixed(2)),
          pingMs: Number(this.pingMs.toFixed(2)),
          modeAiMs: Number(this.modeAiMs.toFixed(2)),
          playersMs: Number(this.playersMs.toFixed(2)),
          combatMs: Number(this.combatMs.toFixed(2)),
          ...entities,
        },
        'Slow simulation tick detected'
      );
    });

    span.end();
  }
}
