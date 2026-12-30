import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FALLBACK_REGULAR_BUILD,
  SKILL_CATALOG,
  STARTER_INVENTORY_ITEM_IDS,
  createStarterBuilds,
  getInventoryGearForSlot,
  getInventoryItem,
  getSkillsForClass,
  parseWeaponIdsCsv,
  sanitizePlayerBuildPayload,
  sanitizeSkillIdForClass,
  serializeWeaponIdsCsv,
} from '../index';

describe('builds, inventory, and skills catalogs', () => {
  it('provides valid starter builds and shared inventory defaults', () => {
    const starters = createStarterBuilds(100);
    expect(starters.length).toBe(2);
    expect(starters[0].classType).toBe('regular');
    expect(starters[1].classType).toBe('mage');
    expect(starters[1].specialSkillId).toBe('skill_inferno_ascension');

    for (const id of STARTER_INVENTORY_ITEM_IDS) {
      expect(getInventoryItem(id)).toBeDefined();
    }
    expect(getInventoryGearForSlot('helm').some((item) => item.id === 'gear_helm_iron')).toBe(
      true
    );
  });

  it('sanitizes invalid build payloads and enforces class weapon/skill rules', () => {
    const sanitizedRegular = sanitizePlayerBuildPayload({
      name: '   Iron   Knight   ',
      classType: 'regular',
      appearance: {
        skinTone: 'not-a-color',
        clothColor: '#112233',
        hairColor: '#abcdef',
        hairAssetKey: 'weapon_sword_iron', // wrong slot -> rejected
        facialHairAssetKey: 'facial_hair_moustache',
      },
      gear: {
        helm: 'gear_helm_iron',
        body: 'gear_helm_iron', // wrong slot -> rejected
        cape: 'gear_cape_cloak',
      },
      weaponIds: ['weapon_sword_iron', 'weapon_mage_hands'], // mage weapon rejected
      specialSkillId: 'skill_inferno_ascension', // mage skill rejected for regular
    });

    expect(sanitizedRegular.name).toBe('Iron Knight');
    expect(sanitizedRegular.appearance.skinTone).toBe(
      DEFAULT_FALLBACK_REGULAR_BUILD.appearance.skinTone
    );
    expect(sanitizedRegular.appearance.clothColor).toBe('#112233');
    expect(sanitizedRegular.appearance.hairColor).toBe('#ABCDEF');
    expect(sanitizedRegular.appearance.hairAssetKey).toBeNull();
    expect(sanitizedRegular.appearance.facialHairAssetKey).toBe('facial_hair_moustache');
    expect(sanitizedRegular.gear.helm).toBe('gear_helm_iron');
    expect(sanitizedRegular.gear.body).toBeNull();
    expect(sanitizedRegular.gear.cape).toBe('gear_cape_cloak');
    expect(sanitizedRegular.weaponIds).toEqual(['weapon_unarmed', 'weapon_sword_iron']);
    expect(sanitizedRegular.specialSkillId).toBeNull();
  });

  it('supports Mage special skill lookup and weapon CSV round-trip', () => {
    const mageSkills = getSkillsForClass('mage');
    expect(mageSkills.map((s) => s.id)).toEqual(['skill_inferno_ascension']);
    expect(getSkillsForClass('regular')).toEqual([]);
    expect(sanitizeSkillIdForClass('mage', 'skill_inferno_ascension')).toBe(
      'skill_inferno_ascension'
    );
    expect(sanitizeSkillIdForClass('regular', 'skill_inferno_ascension')).toBeNull();
    expect(SKILL_CATALOG.skill_inferno_ascension.clipName).toBe('Cast_Inferno_Ascension');
    expect(SKILL_CATALOG.skill_inferno_ascension.castPolicy).toEqual({
      movementMode: 'locked',
      blockBasicActions: true,
      aimMode: 'until_launch',
      aimTrackingSeconds: 3.15,
    });

    const csv = serializeWeaponIdsCsv(['weapon_unarmed', 'weapon_bow_fire']);
    expect(parseWeaponIdsCsv(csv, 'regular')).toEqual([
      'weapon_unarmed',
      'weapon_bow_fire',
    ]);
    expect(parseWeaponIdsCsv('', 'mage')).toEqual(['weapon_mage_hands']);
  });
});
