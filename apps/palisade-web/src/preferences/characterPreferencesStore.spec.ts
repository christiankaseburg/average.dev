import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
} from '@average.dev/palisade-shared';
import {
  getCharacterPreferences,
  getSavedCharacterMaterialColors,
  getSavedCharacterOverrides,
  resetSavedCharacterPreferences,
  setSavedMaterialSlotColor,
  useCharacterPreferences,
} from './characterPreferencesStore';

describe('characterPreferencesStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSavedCharacterPreferences();
  });

  it('defaults to the base character catalog material colors', () => {
    expect(getCharacterPreferences()).toEqual({ materialColors: {} });
    expect(getSavedCharacterOverrides()).toEqual({
      materialColors: {
        Character_Skin: DEFAULT_CHARACTER_SKIN_COLOR,
        Character_Cloth: DEFAULT_SUBLIGACULUM_COLOR,
      },
    });
  });

  it('persists material overrides, ignores invalid hex, and resets cleanly', () => {
    const { result } = renderHook(() => useCharacterPreferences());

    act(() => {
      setSavedMaterialSlotColor(['Character_Skin'], '#7a4b2e');
      setSavedMaterialSlotColor(['Character_Cloth'], '#7e2e2b');
      setSavedMaterialSlotColor(['Character_Skin'], 'not-a-hex');
    });

    expect(result.current.materialColors).toEqual({
      Character_Skin: '#7A4B2E',
      Character_Cloth: '#7E2E2B',
    });
    expect(getSavedCharacterMaterialColors()).toEqual({
      Character_Skin: '#7A4B2E',
      Character_Cloth: '#7E2E2B',
    });

    const persisted = JSON.parse(
      window.localStorage.getItem('palisade.characterPreferences') ?? '{}'
    );
    expect(persisted.materialColors.Character_Skin).toBe('#7A4B2E');

    act(() => {
      resetSavedCharacterPreferences();
    });

    expect(getSavedCharacterOverrides().materialColors).toEqual({
      Character_Skin: DEFAULT_CHARACTER_SKIN_COLOR,
      Character_Cloth: DEFAULT_SUBLIGACULUM_COLOR,
    });
  });
});
