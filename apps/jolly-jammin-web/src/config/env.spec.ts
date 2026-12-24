import { describe, expect, it } from 'vitest';
import { resolveConfig } from './env';

describe('resolveConfig', () => {
  it('defaults to the page host and port 2569', () => {
    const cfg = resolveConfig({}, { hostname: '192.168.1.5', protocol: 'http:' });
    expect(cfg.apiHttpUrl).toBe('http://192.168.1.5:2569');
    expect(cfg.apiWsUrl).toBe('ws://192.168.1.5:2569');
  });

  it('honours overrides and https', () => {
    const cfg = resolveConfig(
      { VITE_API_HOST: 'api.example.com', VITE_API_PORT: '443' },
      { hostname: 'x', protocol: 'https:' }
    );
    expect(cfg.apiWsUrl).toBe('wss://api.example.com:443');
  });
});
