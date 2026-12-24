import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeshLambertMaterial } from 'three';
import { resolveModelsBasePath, setManifestForTests } from './assetManifest';
import { disposePlaceholders, getPlaceholderParts, hasPlaceholder } from './placeholders';
import { getLoadedModel, loadModel, preloadAssets, resetModelCacheForTests } from './useModel';

afterEach(() => {
  vi.unstubAllGlobals();
  setManifestForTests(null);
  resetModelCacheForTests();
  disposePlaceholders();
});

describe('placeholders', () => {
  const KEYS = [
    'frosty_tile',
    'sweeper',
    'sliding_present',
    'bumper_snowman',
    'start_arch',
    'finish_arch',
    'christmas_tree',
    'present_stack',
    'candy_cane',
    'snow_pile',
    'lamp_post',
    'checkpoint_flag',
    'marshmallow',
    'character_gingerbread',
    'character_snowman',
    'character_santa',
    'character_grumpy',
    'character_scrooge',
    'jump_ramp',
    'slalom_gate',
    'snow_rock',
    'peppermint',
    'ginger_cookie',
    'marshmallow',
    'cocoa_mug',
  ];

  it('provides primitive parts for every logical key used by the game', () => {
    for (const key of KEYS) {
      expect(hasPlaceholder(key)).toBe(true);
      const parts = getPlaceholderParts(key);
      expect(parts.length).toBeGreaterThan(0);
      for (const part of parts) {
        expect(part.geometry.getAttribute('position').count).toBeGreaterThan(0);
        expect(part.material).toBeInstanceOf(MeshLambertMaterial);
      }
    }
  });

  it('caches parts and returns an empty list for unknown keys', () => {
    expect(getPlaceholderParts('frosty_tile')).toBe(getPlaceholderParts('frosty_tile'));
    expect(getPlaceholderParts('nope')).toEqual([]);
  });

  it('frosty tile body is a per-instance colored 1.9 x 0.5 x 1.9 box with its top at y=0', () => {
    const [body] = getPlaceholderParts('frosty_tile');
    expect(body.perInstanceColor).toBe(true);
    body.geometry.computeBoundingBox();
    const box = body.geometry.boundingBox;
    expect(box?.max.y).toBeCloseTo(0, 5);
    expect(box?.min.y).toBeCloseTo(-0.5, 5);
    expect((box?.max.x ?? 0) - (box?.min.x ?? 0)).toBeCloseTo(1.9, 5);
  });
});

describe('model loading never blocks the game', () => {
  it('preloadAssets resolves when the manifest is missing (404)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 404 })));
    setManifestForTests(null);
    await expect(preloadAssets(['sweeper', 'character_santa'], 2000)).resolves.toBeUndefined();
    expect(getLoadedModel('sweeper')).toBeNull();
  });

  it('preloadAssets resolves when the network throws', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    setManifestForTests(null);
    await expect(preloadAssets(['frosty_tile'], 2000)).resolves.toBeUndefined();
  });

  it('keys missing from a loaded manifest resolve to null', async () => {
    setManifestForTests({ version: 1, assets: {} });
    await expect(loadModel('sweeper')).resolves.toBeNull();
  });

  it('preloadAssets gives up after the timeout', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    setManifestForTests(null);
    const done = preloadAssets(['sweeper'], 500);
    await vi.advanceTimersByTimeAsync(600);
    await expect(done).resolves.toBeUndefined();
    vi.useRealTimers();
  });
});

describe('resolveModelsBasePath', () => {
  it('defaults to /assets/models/ when unset or blank', () => {
    expect(resolveModelsBasePath(undefined)).toBe('/assets/models/');
    expect(resolveModelsBasePath('')).toBe('/assets/models/');
    expect(resolveModelsBasePath('   ')).toBe('/assets/models/');
  });

  it('normalizes custom base paths to end with a trailing slash', () => {
    expect(resolveModelsBasePath('/assets/models/abc123')).toBe('/assets/models/abc123/');
    expect(resolveModelsBasePath('/assets/models/abc123/')).toBe('/assets/models/abc123/');
    expect(resolveModelsBasePath('  /custom/models  ')).toBe('/custom/models/');
  });
});
