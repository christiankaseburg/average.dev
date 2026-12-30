import { describe, expect, it } from 'vitest';
import {
  BOW_SHOT_CHAIN,
  SWORD_COMBO,
  UNARMED_PUNCH_COMBO,
} from '../player';
import {
  ASSET_CATALOG,
  CHARACTER_ASSETS,
  CHARACTER_BODY_REGIONS,
  CHARACTER_HAIR_COLOR_PRESETS,
  CHARACTER_SKIN_COLOR_PRESETS,
  CHARACTER_SOCKETS,
  DEFAULT_CHARACTER_ASSET_KEY,
  DEFAULT_CHARACTER_HAIR_COLOR,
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
  getItemsByEquipmentSlot,
  isKnownAssetKey,
  resolveSlotMaterialColors,
} from './catalog';

describe('asset catalog', () => {
  it('registers the base character with expected clips, sockets, body regions, combo chain, and preload flag', () => {
    expect(DEFAULT_CHARACTER_ASSET_KEY).toBe('character_base');
    expect(CHARACTER_ASSETS.map((a) => a.key)).toEqual(['character_base']);

    const base = getAssetDefinition(DEFAULT_CHARACTER_ASSET_KEY);
    expect(base).toBeDefined();
    expect(base?.category).toBe('character');
    expect(base?.targetHeightMeters).toBe(1.7);
    expect(base?.expectedAnimations).toEqual([
      'Idle',
      'Walk',
      'Run',
      'Attack_Punch_1',
      'Attack_Punch_2',
      'Attack_Sword_1',
      'Attack_Sword_2',
      'Attack_Bow_Shot',
      'Attack_Mage_1',
      'Attack_Mage_2',
      'Cast_Inferno_Ascension',
    ]);
    expect(base?.preloadInMatch).toBe(true);
    expect(MATCH_PRELOAD_ASSET_KEYS).toContain(DEFAULT_CHARACTER_ASSET_KEY);
    expect(MATCH_PRELOAD_ASSET_KEYS).toContain('weapon_sword_iron');
    expect(MATCH_PRELOAD_ASSET_KEYS).toContain('weapon_bow_wood');
    expect(base?.sockets).toEqual(CHARACTER_SOCKETS);
    expect(base?.sockets?.length).toBe(12);
    expect(base?.bodyRegions).toEqual(CHARACTER_BODY_REGIONS);
    expect(base?.bodyRegions?.length).toBe(7);
    expect(UNARMED_PUNCH_COMBO.map((s) => s.clipName)).toEqual([
      'Attack_Punch_1',
      'Attack_Punch_2',
    ]);
    expect(SWORD_COMBO.map((s) => s.clipName)).toEqual([
      'Attack_Sword_1',
      'Attack_Sword_2',
    ]);
    expect(BOW_SHOT_CHAIN.map((s) => s.clipName)).toEqual(['Attack_Bow_Shot']);
  });

  it('defines default tan skin tone, burlap subligaculum, and espresso hair colors matching curated presets', () => {
    expect(DEFAULT_CHARACTER_SKIN_COLOR).toBe('#DCAA82');
    expect(CHARACTER_SKIN_COLOR_PRESETS.find((p) => p.id === 'tan')?.hex).toBe(
      DEFAULT_CHARACTER_SKIN_COLOR
    );

    expect(DEFAULT_SUBLIGACULUM_COLOR).toBe('#7A634B');
    expect(SUBLIGACULUM_COLOR_PRESETS.find((p) => p.id === 'burlap')?.hex).toBe(
      DEFAULT_SUBLIGACULUM_COLOR
    );

    expect(DEFAULT_CHARACTER_HAIR_COLOR).toBe('#3B281E');
    expect(CHARACTER_HAIR_COLOR_PRESETS.find((p) => p.id === 'espresso')?.hex).toBe(
      DEFAULT_CHARACTER_HAIR_COLOR
    );
    expect(CHARACTER_HAIR_COLOR_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it('exposes declarative customizableMaterials including hair and default material color maps', () => {
    const base = getAssetDefinition('character_base');
    expect(base?.customizableMaterials?.map((s) => s.slotId)).toEqual([
      'skin',
      'subligaculum',
      'hair',
    ]);
    expect(getDefaultMaterialColors(base)).toEqual({
      Character_Skin: '#DCAA82',
      Character_Cloth: '#7A634B',
      Character_Hair: '#3B281E',
    });

    expect(getDefaultMaterialColors(undefined)).toEqual({});
  });

  it('resolves logical slot colors into GLTF material override maps with base precedence', () => {
    const base = getAssetDefinition('character_base');
    expect(
      resolveSlotMaterialColors(
        base,
        { skin: '#4E2F1E', subligaculum: undefined, hair: '#8A3F26' },
        { Character_Skin: '#A46C46', Character_Cloth: '#7E2E2B' }
      )
    ).toEqual({
      Character_Skin: '#4E2F1E',
      Character_Cloth: '#7E2E2B',
      Character_Hair: '#8A3F26',
    });

    expect(
      resolveSlotMaterialColors(base, {
        subligaculum: '#33486B',
      })
    ).toEqual({
      Character_Skin: '#DCAA82',
      Character_Cloth: '#33486B',
      Character_Hair: '#3B281E',
    });
  });

  it('registers cosmetic and equipment assets with valid attachment metadata', () => {
    expect(ITEM_ASSETS.length).toBeGreaterThan(0);
    expect(getItemsByEquipmentSlot('hair').map((i) => i.key)).toEqual([
      'hair_short_crop',
      'hair_swept_warrior',
      'hair_topknot',
    ]);
    expect(getItemsByEquipmentSlot('facialHair').map((i) => i.key)).toEqual([
      'facial_hair_moustache',
    ]);

    const legs = getAssetDefinition('gear_legs_trousers');
    expect(legs?.equipment?.mode).toBe('skinned');
    expect(legs?.equipment?.hidesBodyRegions).toContain('legs_default');
    expect(legs?.equipment?.hidesBodyRegions).toContain('pelvis');
    expect(legs?.equipment?.hidesBodyRegions).toContain('upper_legs');

    const helm = getAssetDefinition('gear_helm_iron');
    expect(helm?.equipment?.mode).toBe('socket');
    expect(helm?.equipment?.socketName).toBe('HelmSocket');
    expect(helm?.equipment?.hidesSlots).toEqual(['hair']);

    expect(getAssetDefinition('weapon_sword_iron')?.equipment?.socketName).toBe(
      'HandSocket.R'
    );
    expect(getAssetDefinition('weapon_bow_wood')?.equipment?.socketName).toBe(
      'HandSocket.L'
    );
    expect(getAssetDefinition('weapon_bow_fire')?.equipment?.socketName).toBe(
      'HandSocket.L'
    );
  });

  it('registers structure assets for the wood wall kit, tower, gate, medieval keep, and TD tiers with preload enabled', () => {
    const expectedStructures = [
      'wood_wall_straight',
      'wood_wall_arm',
      'wood_wall_post',
      'wood_tower',
      'wood_gate',
      'medieval_keep',
      'maritime_wall_straight',
      'maritime_wall_arm',
      'maritime_wall_post',
      'coastal_watchtower',
      'citadel_gate',
      'enchanted_wall_straight',
      'enchanted_wall_arm',
      'enchanted_wall_post',
      'arcane_watchtower',
      'arcane_gate',
      'td_sector_citadel',
    ];
    expect(STRUCTURE_ASSETS.map((a) => a.key)).toEqual(expectedStructures);
    for (const key of expectedStructures) {
      const def = getAssetDefinition(key);
      expect(def?.category).toBe('structure');
      expect(def?.expectedAnimations).toEqual([]);
      expect(def?.preloadInMatch).toBe(true);
      expect(MATCH_PRELOAD_ASSET_KEYS).toContain(key);
    }

    expect(NPC_ASSETS.map((a) => a.key)).toEqual([
      'npc_tower_archer',
      'npc_raider_goblin',
      'npc_siege_brute',
      'npc_minotaur_boss',
      'npc_peasant_militia',
      'npc_footman',
      'npc_crossbowman',
      'npc_tower_shield_bearer',
      'npc_berserker',
      'npc_battle_mage',
      'npc_executioner',
    ]);
    for (const npc of NPC_ASSETS) {
      expect(npc.category).toBe('npc');
      expect(npc.preloadInMatch).toBe(true);
      expect(MATCH_PRELOAD_ASSET_KEYS).toContain(npc.key);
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
