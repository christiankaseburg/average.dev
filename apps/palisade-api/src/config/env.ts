import path from 'node:path';
import dotenv from 'dotenv';
import { DEFAULT_API_PORT, DEFAULT_WEB_PORT } from '@average.dev/palisade-shared';

export interface TelemetryConfig {
  enabled: boolean;
  otlpEndpoint: string;
  serviceName: string;
  slowTickThresholdMs: number;
  metricExportIntervalMs: number;
  logLevel: string;
}

export interface AppConfig {
  nodeEnv: string;
  host: string;
  port: number;
  corsOrigin: string;
  enableColyseusMonitor: boolean;
  telemetry: TelemetryConfig;
}

let envLoaded = false;

function ensureDotenvLoaded(): void {
  if (envLoaded) {
    return;
  }
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  envLoaded = true;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function parsePositiveNumber(raw: string | undefined, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  return raw.toLowerCase() === 'true' || raw === '1';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (env === process.env) {
    ensureDotenvLoaded();
  }
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const defaultLogLevel = nodeEnv === 'test' ? 'silent' : 'info';
  return {
    nodeEnv,
    host: env.HOST?.trim() || '0.0.0.0',
    port: parsePositiveInt(env.PORT, DEFAULT_API_PORT),
    corsOrigin: env.CORS_ORIGIN?.trim() || `http://localhost:${DEFAULT_WEB_PORT}`,
    enableColyseusMonitor: parseBoolean(env.ENABLE_COLYSEUS_MONITOR, nodeEnv !== 'production'),
    telemetry: {
      enabled: parseBoolean(env.OTEL_ENABLED, false),
      otlpEndpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() || 'http://localhost:4318',
      serviceName: env.OTEL_SERVICE_NAME?.trim() || 'palisade-api',
      slowTickThresholdMs: parsePositiveNumber(env.OTEL_SLOW_TICK_MS, 20),
      metricExportIntervalMs: parsePositiveInt(env.OTEL_METRIC_EXPORT_INTERVAL_MS, 10000),
      logLevel: env.LOG_LEVEL?.trim() || defaultLogLevel,
    },
  };
}
