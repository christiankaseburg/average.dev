import { describe, expect, it } from 'vitest';
import { DEFAULT_API_PORT } from '@average.dev/palisade-shared';
import { loadConfig } from './config/env';
import { isAllowedCorsOrigin } from './server';

describe('palisade-api server config and CORS', () => {
  it('loads expected default values', () => {
    const config = loadConfig({});
    expect(config.port).toBe(DEFAULT_API_PORT);
    expect(config.host).toBe('0.0.0.0');
    expect(config.nodeEnv).toBe('development');
    expect(config.enableColyseusMonitor).toBe(true);
  });

  it('allows LAN origins in development and rejects unknown origins in production', () => {
    const devConfig = { corsOrigin: 'http://localhost:4203', nodeEnv: 'development' };
    expect(isAllowedCorsOrigin(undefined, devConfig)).toBe(true);
    expect(isAllowedCorsOrigin('http://localhost:4203', devConfig)).toBe(true);
    expect(isAllowedCorsOrigin('http://192.168.1.42:4203', devConfig)).toBe(true);
    expect(isAllowedCorsOrigin('http://10.0.0.15:4203', devConfig)).toBe(true);
    expect(isAllowedCorsOrigin('https://evil.example.com', devConfig)).toBe(false);

    const prodConfig = { corsOrigin: 'https://palisade.average.dev', nodeEnv: 'production' };
    expect(isAllowedCorsOrigin('https://palisade.average.dev', prodConfig)).toBe(true);
    expect(isAllowedCorsOrigin('http://192.168.1.42:4203', prodConfig)).toBe(false);
  });
});
