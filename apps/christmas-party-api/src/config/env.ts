import path from 'node:path';
import dotenv from 'dotenv';

export interface AppConfig {
  nodeEnv: string;
  host: string;
  port: number;
  corsOrigin: string;
  enableColyseusMonitor: boolean;
}

let envLoaded = false;

function ensureDotenvLoaded(): void {
  if (envLoaded) return;
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  envLoaded = true;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  return raw.toLowerCase() === 'true' || raw === '1';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (env === process.env) ensureDotenvLoaded();
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  return {
    nodeEnv,
    host: env.HOST?.trim() || '0.0.0.0',
    port: parsePositiveInt(env.PORT, 2569),
    corsOrigin: env.CORS_ORIGIN?.trim() || 'http://localhost:4202',
    enableColyseusMonitor: parseBoolean(env.ENABLE_COLYSEUS_MONITOR, nodeEnv !== 'production'),
  };
}
