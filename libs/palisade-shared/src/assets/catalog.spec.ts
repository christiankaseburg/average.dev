import { describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  CHARACTER_ASSETS,
  CHARACTER_SKIN_COLOR_PRESETS,
  DEFAULT_CHARACTER_ASSET_KEY,
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
  ITEM_ASSETS,
  MATCH_PRELOAD_ASSET_KEYS,
  NPC_ASSETS,
  STRUCTURE_ASSETS,
  SUBLIGACULUM_COLOR_PRESETS,
  getAssetDefinition,
  getAssetsByCategory,
  getDefaultMaterialColors,
  isKnownAssetKey,
  resolveSlotMaterialColors,
} from './catalog';

describe('asset catalog', () => {
  it('registers the base character with expected clips and preload flag', () => {
    expect(DEFAULT_CHARACTER_ASSET_KEY).toBe('character_base');
    expect(CHARACTER_ASSETS.map((a) => a.key)).toEqual(['character_base']);

    const base = getAssetDefinition(DEFAULT_CHARACTER_ASSET_KEY);
    expect(base).toBeDefined();
    expect(base?.category).toBe('character');
    expect(base?.targetHeightMeters).toBe(1.7);
    expect(base?.expectedAnimations).toEqual(['Idle', 'Move', 'Attack']);
    expect(base?.preloadInMatch).toBe(true);
    expect(MATCH_PRELOAD_ASSET_KEYS).toContain(DEFAULT_CHARACTER_ASSET_KEY);
  });

  it('defines default tan skin tone matching a curated preset entry', () => {
    expect(DEFAULT_CHARACTER_SKIN_COLOR).toBe('#DCAA82');
    const tanPreset = CHARACTER_SKIN_COLOR_PRESETS.find((p) => p.id === 'tan');
    expect(tanPreset).toBeDefined();
    expect(tanPreset?.hex).toBe(DEFAULT_CHARACTER_SKIN_COLOR);
    expect(CHARACTER_SKIN_COLOR_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it('defines default burlap subligaculum color matching a curated preset entry', () => {
    expect(DEFAULT_SUBLIGACULUM_COLOR).toBe('#7A634B');
    const burlapPreset = SUBLIGACULUM_COLOR_PRESETS.find((p) => p.id === 'burlap');
    expect(burlapPreset).toBeDefined();
    expect(burlapPreset?.hex).toBe(DEFAULT_SUBLIGACULUM_COLOR);
    expect(SUBLIGACULUM_COLOR_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it('exposes declarative customizableMaterials and default material color maps', () => {
    const base = getAssetDefinition('character_base');
    expect(base?.customizableMaterials?.map((s) => s.slotId)).toEqual([
      'skin',
      'subligaculum',
    ]);
    expect(getDefaultMaterialColors(base)).toEqual({
      Character_Skin: '#DCAA82',
      Character_Cloth: '#7A634B',
    });

    expect(getDefaultMaterialColors(undefined)).toEqual({});
  });

  it('resolves logical slot colors into GLTF material override maps with base precedence', () => {
    const base = getAssetDefinition('character_base');
    expect(
      resolveSlotMaterialColors(
        base,
        { skin: '#4E2F1E', subligaculum: undefined },
        { Character_Skin: '#A46C46', Character_Cloth: '#7E2E2B' }
      )
    ).toEqual({
      Character_Skin: '#4E2F1E',
      Character_Cloth: '#7E2E2B',
    });

    expect(
      resolveSlotMaterialColors(base, {
        subligaculum: '#33486B',
      })
    ).toEqual({
      Character_Skin: '#DCAA82',
      Character_Cloth: '#33486B',
    });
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
