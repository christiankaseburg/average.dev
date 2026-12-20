import path from 'node:path';
import dotenv from 'dotenv';
import { GAME_CONSTANTS } from '@average.dev/barrowfolk-shared';

export type DatabaseDriver = 'memory' | 'sqlite';

export interface AppConfig {
  nodeEnv: string;
  host: string;
  port: number;
  corsOrigin: string;
  databaseDriver: DatabaseDriver;
  databaseUrl: string;
  maxPlayersPerLobby: number;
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
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  return raw.toLowerCase() === 'true' || raw === '1';
}

function parseDatabaseDriver(raw: string | undefined): DatabaseDriver {
  if (raw === 'memory') return 'memory';
  return 'sqlite';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (env === process.env) {
    ensureDotenvLoaded();
  }

  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const defaultMonitor = nodeEnv !== 'production';

  return {
    nodeEnv,
    host: env.HOST?.trim() || '0.0.0.0',
    port: parsePositiveInt(env.PORT, 2568),
    corsOrigin: env.CORS_ORIGIN?.trim() || 'http://localhost:4201',
    databaseDriver: parseDatabaseDriver(env.DATABASE_DRIVER?.trim().toLowerCase()),
    databaseUrl: env.DATABASE_URL?.trim() || './data/barrowfolk.db',
    maxPlayersPerLobby: parsePositiveInt(
      env.MAX_PLAYERS_PER_LOBBY,
      GAME_CONSTANTS.MAX_PLAYERS_DEFAULT
    ),
    enableColyseusMonitor: parseBoolean(env.ENABLE_COLYSEUS_MONITOR, defaultMonitor),
  };
}
