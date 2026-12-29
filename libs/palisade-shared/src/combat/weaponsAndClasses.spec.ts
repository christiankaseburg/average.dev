import { describe, expect, it } from 'vitest';
import {
  BASE_CLASS_PROFILE,
  CLASS_PROFILES,
  defineClassProfile,
  getAllowedWeaponIdsForClass,
  getClassProfile,
  sanitizeWeaponIdForClass,
} from './classes';
import {
  WEAPON_CATALOG,
  WEAPON_IDS,
  getDefaultWeaponIdForStyle,
  getWeaponDefinition,
  isWeaponId,
  resolveWeaponDefinition,
} from './weapons';

describe('WEAPON_CATALOG and CLASS_PROFILES', () => {
  it('defines unified weapon catalog including the temporary Ember Recurve Bow', () => {
    expect(WEAPON_IDS).toEqual([
      'weapon_unarmed',
      'weapon_sword_iron',
      'weapon_bow_wood',
      'weapon_bow_fire',
      'weapon_mage_hands',
    ]);
    expect(isWeaponId('weapon_bow_fire')).toBe(true);
    expect(isWeaponId('toString')).toBe(false);
    expect(WEAPON_CATALOG.weapon_bow_wood.projectileId).toBe('wood_arrow');
    expect(WEAPON_CATALOG.weapon_bow_fire.projectileId).toBe('fire_arrow');
    expect(WEAPON_CATALOG.weapon_bow_fire.offHandAssetKey).toBe('weapon_bow_fire');
    expect(WEAPON_CATALOG.weapon_bow_fire.behaviorId).toBe('bow_draw');
    expect(WEAPON_CATALOG.weapon_bow_fire.vfx?.nockedArrowEmissive).toBeDefined();
    expect(WEAPON_CATALOG.weapon_mage_hands.projectileId).toBe('arcane_orb');
    expect(WEAPON_CATALOG.weapon_sword_iron.mainHandAssetKey).toBe('weapon_sword_iron');
    expect(getWeaponDefinition('missing')).toBeUndefined();
    expect(getDefaultWeaponIdForStyle('bow')).toBe('weapon_bow_wood');
    expect(resolveWeaponDefinition('weapon_bow_fire').id).toBe('weapon_bow_fire');
    expect(resolveWeaponDefinition(undefined, 'mage_hand').id).toBe('weapon_mage_hands');
  });

  it('derives allowed weapon lists and styles cleanly from class profiles', () => {
    expect(getAllowedWeaponIdsForClass('regular')).toEqual([
      'weapon_unarmed',
      'weapon_sword_iron',
      'weapon_bow_wood',
      'weapon_bow_fire',
    ]);
    expect(getAllowedWeaponIdsForClass('mage')).toEqual(['weapon_mage_hands']);
    expect(getClassProfile('regular').allowedWeaponStyles).toEqual([
      'unarmed',
      'sword',
      'bow',
    ]);
    expect(getClassProfile('mage').defaultWeaponId).toBe('weapon_mage_hands');

    expect(sanitizeWeaponIdForClass('mage', 'weapon_bow_fire')).toBe('weapon_mage_hands');
    expect(sanitizeWeaponIdForClass('regular', 'weapon_mage_hands')).toBe('weapon_unarmed');
    expect(sanitizeWeaponIdForClass('regular', 'weapon_bow_fire')).toBe('weapon_bow_fire');

    const custom = defineClassProfile({
      buildType: 'regular',
      label: 'Custom Archer',
      description: 'Test profile',
      allowedWeaponIds: ['weapon_bow_fire'],
      defaultWeaponId: 'weapon_bow_fire',
      moveSpeedMultiplier: 1.1,
    });
    expect(custom.maxHp).toBe(BASE_CLASS_PROFILE.maxHp);
    expect(custom.moveSpeedMultiplier).toBe(1.1);
    expect(custom.allowedWeaponStyles).toEqual(['bow']);
    expect(CLASS_PROFILES.regular.label).toBe('Regular');
  });
});
