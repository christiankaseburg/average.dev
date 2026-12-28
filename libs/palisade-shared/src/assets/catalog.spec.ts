import { describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  CHARACTER_ASSETS,
  DEFAULT_CHARACTER_ASSET_KEY,
  ITEM_ASSETS,
  MATCH_PRELOAD_ASSET_KEYS,
  NPC_ASSETS,
  STRUCTURE_ASSETS,
  getAssetDefinition,
  getAssetsByCategory,
  isKnownAssetKey,
} from './catalog';

describe('asset catalog', () => {
  it('registers the default settler character with expected clips and preload flag', () => {
    const settler = getAssetDefinition(DEFAULT_CHARACTER_ASSET_KEY);
    expect(settler).toBeDefined();
    expect(settler?.category).toBe('character');
    expect(settler?.targetHeightMeters).toBe(1.7);
    expect(settler?.expectedAnimations).toEqual(['Idle', 'Move', 'Attack']);
    expect(settler?.preloadInMatch).toBe(true);
    expect(MATCH_PRELOAD_ASSET_KEYS).toContain(DEFAULT_CHARACTER_ASSET_KEY);
  });

  it('registers structure assets for the wood wall kit and wood tower with preload enabled', () => {
    expect(STRUCTURE_ASSETS.map((a) => a.key)).toEqual([
      'wood_wall_straight',
      'wood_wall_arm',
      'wood_wall_post',
      'wood_tower',
    ]);
    for (const key of [
      'wood_wall_straight',
      'wood_wall_arm',
      'wood_wall_post',
      'wood_tower',
    ]) {
      const def = getAssetDefinition(key);
      expect(def?.category).toBe('structure');
      expect(def?.expectedAnimations).toEqual([]);
      expect(def?.preloadInMatch).toBe(true);
      expect(MATCH_PRELOAD_ASSET_KEYS).toContain(key);
    }
  });

  it('filters catalog entries cleanly by category and exposes extensible slices', () => {
    expect(getAssetsByCategory('character')).toEqual(CHARACTER_ASSETS);
    expect(getAssetsByCategory('npc')).toEqual(NPC_ASSETS);
    expect(getAssetsByCategory('item')).toEqual(ITEM_ASSETS);
    expect(getAssetsByCategory('structure')).toEqual(STRUCTURE_ASSETS);
    expect(ASSET_CATALOG.length).toBeGreaterThanOrEqual(CHARACTER_ASSETS.length);
  });

  it('safely rejects unknown keys and prototype properties', () => {
    expect(isKnownAssetKey(DEFAULT_CHARACTER_ASSET_KEY)).toBe(true);
    expect(isKnownAssetKey('nonexistent_asset')).toBe(false);
    expect(isKnownAssetKey('toString')).toBe(false);
    expect(getAssetDefinition('toString')).toBeUndefined();
    expect(isKnownAssetKey(42)).toBe(false);
  });
});
