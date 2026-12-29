import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config/env';
import {
  getAggregatedRoomCounts,
  registerRoomMetricsSource,
  resetRoomMetricsSources,
  unregisterRoomMetricsSource,
} from './metrics';

describe('observability metrics & config', () => {
  afterEach(() => {
    resetRoomMetricsSources();
  });

  it('aggregates live entity counts across multiple rooms and cleans up on unregister', () => {
    expect(getAggregatedRoomCounts()).toEqual({
      rooms: 0,
      players: 0,
      npcs: 0,
      structures: 0,
      projectiles: 0,
    });

    registerRoomMetricsSource('room-a', () => ({
      players: 3,
      npcs: 12,
      structures: 45,
      projectiles: 4,
    }));
    registerRoomMetricsSource('room-b', () => ({
      players: 1,
      npcs: 8,
      structures: 20,
      projectiles: 2,
    }));

    expect(getAggregatedRoomCounts()).toEqual({
      rooms: 2,
      players: 4,
      npcs: 20,
      structures: 65,
      projectiles: 6,
    });

    unregisterRoomMetricsSource('room-a');
    expect(getAggregatedRoomCounts()).toEqual({
      rooms: 1,
      players: 1,
      npcs: 8,
      structures: 20,
      projectiles: 2,
    });
  });

  it('defaults telemetry to disabled and silences logs in test env', () => {
    const config = loadConfig({ NODE_ENV: 'test' });
    expect(config.telemetry).toEqual({
      enabled: false,
      otlpEndpoint: 'http://localhost:4318',
      serviceName: 'palisade-api',
      slowTickThresholdMs: 20,
      metricExportIntervalMs: 10000,
      logLevel: 'silent',
    });
  });

  it('parses explicit telemetry overrides from env', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      OTEL_ENABLED: 'true',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://alloy:4318',
      OTEL_SERVICE_NAME: 'palisade-prod',
      OTEL_SLOW_TICK_MS: '15.5',
      OTEL_METRIC_EXPORT_INTERVAL_MS: '5000',
      LOG_LEVEL: 'warn',
    });
    expect(config.telemetry).toEqual({
      enabled: true,
      otlpEndpoint: 'http://alloy:4318',
      serviceName: 'palisade-prod',
      slowTickThresholdMs: 15.5,
      metricExportIntervalMs: 5000,
      logLevel: 'warn',
    });
  });
});
