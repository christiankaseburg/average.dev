import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CHARACTER_HAIR_COLOR,
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
} from '@average.dev/palisade-shared';
import {
  getCharacterPreferences,
  getSavedCharacterMaterialColors,
  getSavedCharacterOverrides,
  resetSavedCharacterPreferences,
  setSavedFacialHairAssetKey,
  setSavedHairAssetKey,
  setSavedMaterialSlotColor,
  subscribeCharacterPreferences,
} from './characterPreferencesStore';

describe('characterPreferencesStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSavedCharacterPreferences();
  });

  it('returns default catalog colors and null hair/facialHair when no overrides are saved', () => {
    expect(getCharacterPreferences()).toEqual({
      materialColors: {},
      hairAssetKey: null,
      facialHairAssetKey: null,
    });
    expect(getSavedCharacterOverrides()).toEqual({
      materialColors: {
        Character_Skin: DEFAULT_CHARACTER_SKIN_COLOR,
        Character_Cloth: DEFAULT_SUBLIGACULUM_COLOR,
        Character_Hair: DEFAULT_CHARACTER_HAIR_COLOR,
      },
    });
  });

  it('persists valid material slot colors, hair, and facial hair selections while ignoring invalid values', () => {
    let notifications = 0;
    const unsubscribe = subscribeCharacterPreferences(() => {
      notifications += 1;
    });

    setSavedMaterialSlotColor(['Character_Skin'], '#7a4b2e');
    setSavedMaterialSlotColor(['Character_Cloth'], '#7e2e2b');
    setSavedMaterialSlotColor(['Character_Hair'], '#8a3f26');
    setSavedMaterialSlotColor(['Character_Skin'], 'not-a-hex');
    setSavedHairAssetKey('hair_topknot');
    setSavedFacialHairAssetKey('facial_hair_moustache');
    setSavedHairAssetKey('nonexistent_hair_key');
    unsubscribe();

    expect(notifications).toBe(6);
    expect(getSavedCharacterMaterialColors()).toEqual({
      Character_Skin: '#7A4B2E',
      Character_Cloth: '#7E2E2B',
      Character_Hair: '#8A3F26',
    });
    expect(getCharacterPreferences()).toEqual({
      materialColors: {
        Character_Skin: '#7A4B2E',
        Character_Cloth: '#7E2E2B',
        Character_Hair: '#8A3F26',
      },
      hairAssetKey: null,
      facialHairAssetKey: 'facial_hair_moustache',
    });

    const persisted = JSON.parse(
      window.localStorage.getItem('palisade.characterPreferences') ?? '{}'
    );
    expect(persisted.materialColors.Character_Skin).toBe('#7A4B2E');
    expect(persisted.materialColors.Character_Hair).toBe('#8A3F26');
    expect(persisted.facialHairAssetKey).toBe('facial_hair_moustache');

    resetSavedCharacterPreferences();
    expect(getSavedCharacterMaterialColors()).toEqual({
      Character_Skin: DEFAULT_CHARACTER_SKIN_COLOR,
      Character_Cloth: DEFAULT_SUBLIGACULUM_COLOR,
      Character_Hair: DEFAULT_CHARACTER_HAIR_COLOR,
    });
    expect(getCharacterPreferences().facialHairAssetKey).toBeNull();
  });
});
