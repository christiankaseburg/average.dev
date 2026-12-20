import { describe, expect, it } from 'vitest';
import { loadConfig } from './env';

describe('loadConfig', () => {
  it('returns sensible defaults when environment variables are unset', () => {
    const config = loadConfig({});

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 2568,
      corsOrigin: 'http://localhost:4201',
      databaseDriver: 'sqlite',
      databaseUrl: './data/barrowfolk.db',
      maxPlayersPerLobby: 16,
      enableColyseusMonitor: true,
    });
  });

  it('parses custom environment overrides', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      PORT: '3005',
      CORS_ORIGIN: 'https://barrowfolk.average.dev',
      DATABASE_DRIVER: 'memory',
      DATABASE_URL: ':memory:',
      MAX_PLAYERS_PER_LOBBY: '24',
    });

    expect(config).toEqual({
      nodeEnv: 'production',
      port: 3005,
      corsOrigin: 'https://barrowfolk.average.dev',
      databaseDriver: 'memory',
      databaseUrl: ':memory:',
      maxPlayersPerLobby: 24,
      enableColyseusMonitor: false,
    });
  });

  it('allows explicitly enabling the Colyseus monitor in production', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      ENABLE_COLYSEUS_MONITOR: 'true',
    });

    expect(config.enableColyseusMonitor).toBe(true);
  });
});
