import { describe, expect, it } from 'vitest';
import { loadConfig } from './env';

describe('loadConfig', () => {
  it('uses sensible defaults', () => {
    const cfg = loadConfig({});
    expect(cfg.port).toBe(2569);
    expect(cfg.host).toBe('0.0.0.0');
    expect(cfg.enableColyseusMonitor).toBe(true);
  });

  it('reads overrides and disables the monitor in production', () => {
    const cfg = loadConfig({ PORT: '3000', NODE_ENV: 'production', CORS_ORIGIN: 'https://x.dev' });
    expect(cfg.port).toBe(3000);
    expect(cfg.enableColyseusMonitor).toBe(false);
    expect(cfg.corsOrigin).toBe('https://x.dev');
  });

  it('falls back on invalid ports', () => {
    expect(loadConfig({ PORT: 'abc' }).port).toBe(2569);
  });
});
