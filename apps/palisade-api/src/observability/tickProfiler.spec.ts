import { trace, type Span, type Tracer } from '@opentelemetry/api';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as metricsModule from './metrics';
import { TickProfiler } from './tickProfiler';

describe('TickProfiler', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('emits zero spans for fast ticks within threshold', () => {
    const startSpan = vi.fn();
    vi.spyOn(trace, 'getTracer').mockReturnValue({
      startSpan,
    } as unknown as Tracer);
    const tickSpy = vi.spyOn(metricsModule, 'recordTickDuration');
    const subphaseSpy = vi.spyOn(metricsModule, 'recordSubphaseDuration');
    const overrunSpy = vi.spyOn(metricsModule, 'recordTickOverrun');

    const profiler = new TickProfiler({
      slowTickThresholdMs: 20,
      roomId: 'room-fast',
      gameMode: 'survivor',
      mapId: 'default',
    });

    profiler.beginTick();
    profiler.markSubphase('ping', 0.2);
    profiler.markSubphase('mode_ai', 4.1);
    profiler.markSubphase('players', 1.3);
    profiler.markSubphase('combat', 0.9);
    const total = profiler.endTick(
      50,
      { players: 2, npcs: 8, structures: 15, projectiles: 3 },
      6.5
    );

    expect(total).toBe(6.5);
    expect(startSpan).not.toHaveBeenCalled();
    expect(tickSpy).toHaveBeenCalledWith(6.5);
    expect(subphaseSpy).toHaveBeenCalledWith('ping', 0.2);
    expect(subphaseSpy).toHaveBeenCalledWith('mode_ai', 4.1);
    expect(subphaseSpy).toHaveBeenCalledWith('players', 1.3);
    expect(subphaseSpy).toHaveBeenCalledWith('combat', 0.9);
    expect(overrunSpy).not.toHaveBeenCalled();
  });

  it('emits exactly one slow-tick anomaly span with subphase and entity attributes when exceeding threshold', () => {
    const end = vi.fn();
    const startSpan = vi.fn().mockReturnValue({
      end,
      spanContext: () => ({
        traceId: '11111111111111111111111111111111',
        spanId: '2222222222222222',
        traceFlags: 1,
      }),
    } as unknown as Span);
    vi.spyOn(trace, 'getTracer').mockReturnValue({
      startSpan,
    } as unknown as Tracer);
    const overrunSpy = vi.spyOn(metricsModule, 'recordTickOverrun');

    const profiler = new TickProfiler({
      slowTickThresholdMs: 20,
      roomId: 'room-slow',
      gameMode: 'survivor',
      mapId: 'meadow_fort',
    });

    profiler.beginTick();
    profiler.markSubphase('ping', 0.5);
    profiler.markSubphase('mode_ai', 28.0);
    profiler.markSubphase('players', 2.0);
    profiler.markSubphase('combat', 1.5);
    profiler.endTick(
      50,
      { players: 4, npcs: 22, structures: 120, projectiles: 7 },
      32.0
    );

    expect(startSpan).toHaveBeenCalledTimes(1);
    expect(startSpan).toHaveBeenCalledWith('palisade.sim.slow_tick', {
      attributes: {
        'room.id': 'room-slow',
        'game.mode': 'survivor',
        'map.id': 'meadow_fort',
        'tick.delta_ms': 50,
        'tick.total_ms': 32,
        'tick.ping_ms': 0.5,
        'tick.mode_ai_ms': 28,
        'tick.players_ms': 2,
        'tick.combat_ms': 1.5,
        'entities.players': 4,
        'entities.npcs': 22,
        'entities.structures': 120,
        'entities.projectiles': 7,
      },
    });
    expect(end).toHaveBeenCalledTimes(1);
    expect(overrunSpy).not.toHaveBeenCalled();
  });

  it('records tick overrun when deltaMs > 55 or totalMs > 50', () => {
    const end = vi.fn();
    vi.spyOn(trace, 'getTracer').mockReturnValue({
      startSpan: vi.fn().mockReturnValue({
        end,
        spanContext: () => ({
          traceId: '11111111111111111111111111111111',
          spanId: '2222222222222222',
          traceFlags: 1,
        }),
      } as unknown as Span),
    } as unknown as Tracer);
    const overrunSpy = vi.spyOn(metricsModule, 'recordTickOverrun');

    const profiler = new TickProfiler({ slowTickThresholdMs: 20 });

    profiler.beginTick();
    profiler.endTick(56, { players: 1, npcs: 0, structures: 0, projectiles: 0 }, 5);
    expect(overrunSpy).toHaveBeenCalledTimes(1);

    profiler.beginTick();
    profiler.endTick(50, { players: 1, npcs: 0, structures: 0, projectiles: 0 }, 51);
    expect(overrunSpy).toHaveBeenCalledTimes(2);
  });
});
