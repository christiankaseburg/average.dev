import { describe, expect, it } from 'vitest';
import { isAllowedCorsOrigin } from '../server';
import { loadConfig } from './env';

describe('loadConfig', () => {
  it('returns sensible defaults when environment variables are unset', () => {
    const config = loadConfig({});

    expect(config).toEqual({
      nodeEnv: 'development',
      host: '0.0.0.0',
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
      HOST: '127.0.0.1',
      PORT: '3005',
      CORS_ORIGIN: 'https://barrowfolk.average.dev',
      DATABASE_DRIVER: 'memory',
      DATABASE_URL: ':memory:',
      MAX_PLAYERS_PER_LOBBY: '24',
    });

    expect(config).toEqual({
      nodeEnv: 'production',
      host: '127.0.0.1',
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

  it('allows LAN origins in development and restricts to explicit origins in production', () => {
    const devCfg = { nodeEnv: 'development', corsOrigin: 'http://localhost:4201' };
    expect(isAllowedCorsOrigin(undefined, devCfg)).toBe(true);
    expect(isAllowedCorsOrigin('http://localhost:4201', devCfg)).toBe(true);
    expect(isAllowedCorsOrigin('http://192.168.1.42:4201', devCfg)).toBe(true);
    expect(isAllowedCorsOrigin('http://10.0.0.15:4201', devCfg)).toBe(true);
    expect(isAllowedCorsOrigin('http://my-mac.local:4201', devCfg)).toBe(true);
    expect(isAllowedCorsOrigin('https://evil.example.com', devCfg)).toBe(false);

    const prodCfg = {
      nodeEnv: 'production',
      corsOrigin: 'https://barrowfolk.average.dev, https://staging.average.dev',
    };
    expect(isAllowedCorsOrigin('https://barrowfolk.average.dev', prodCfg)).toBe(true);
    expect(isAllowedCorsOrigin('https://staging.average.dev', prodCfg)).toBe(true);
    expect(isAllowedCorsOrigin('http://192.168.1.42:4201', prodCfg)).toBe(false);
  });
});
