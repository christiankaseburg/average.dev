import { describe, expect, it } from 'vitest';
import { DEFAULT_API_PORT } from '@average.dev/palisade-shared';
import { resolveAppConfig } from './env';

describe('resolveAppConfig', () => {
  it('derives localhost URLs by default', () => {
    expect(resolveAppConfig({}, { hostname: 'localhost', protocol: 'http:' })).toEqual({
      apiHttpUrl: `http://localhost:${DEFAULT_API_PORT}`,
      apiWsUrl: `ws://localhost:${DEFAULT_API_PORT}`,
    });
  });

  it('derives LAN URLs for mobile devices on the same network', () => {
    expect(resolveAppConfig({}, { hostname: '192.168.1.25', protocol: 'http:' })).toEqual({
      apiHttpUrl: `http://192.168.1.25:${DEFAULT_API_PORT}`,
      apiWsUrl: `ws://192.168.1.25:${DEFAULT_API_PORT}`,
    });
  });

  it('uses secure protocols on https and honors explicit overrides', () => {
    expect(
      resolveAppConfig({ VITE_API_PORT: '3000' }, { hostname: 'palisade.dev', protocol: 'https:' })
    ).toEqual({
      apiHttpUrl: 'https://palisade.dev:3000',
      apiWsUrl: 'wss://palisade.dev:3000',
    });

    expect(
      resolveAppConfig(
        {
          VITE_API_HTTP_URL: 'https://api.example.com',
          VITE_API_WS_URL: 'wss://ws.example.com',
        },
        { hostname: 'localhost', protocol: 'http:' }
      )
    ).toEqual({
      apiHttpUrl: 'https://api.example.com',
      apiWsUrl: 'wss://ws.example.com',
    });
  });
});
