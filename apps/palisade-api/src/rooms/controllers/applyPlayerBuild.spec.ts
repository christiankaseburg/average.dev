import { describe, expect, it } from 'vitest';
import { PlayerSchema } from '../schema/GameState';
import {
  applyBuildToPlayerSchema,
  applyClassFallbackToPlayerSchema,
  resolvePlayerAllowedWeapons,
  sanitizeWeaponForPlayer,
} from './applyPlayerBuild';

describe('applyPlayerBuild', () => {
  it('applies sanitized build appearance, gear, weapons, and skill onto PlayerSchema', () => {
    const player = new PlayerSchema();
    const applied = applyBuildToPlayerSchema(player, {
      name: 'Sky Duelist',
      classType: 'regular',
      appearance: {
        skinTone: '#c68e64',
        clothColor: '#33486b',
        hairColor: '#1c1b1e',
        hairAssetKey: 'hair_topknot',
        facialHairAssetKey: 'facial_hair_moustache',
      },
      gear: {
        helm: 'gear_helm_iron',
        body: 'gear_body_tunic',
        legs: 'gear_legs_trousers',
        boots: 'gear_boots_leather',
        gloves: 'gear_gloves_leather',
        belt: 'gear_belt_leather',
        cape: 'gear_cape_cloak',
      },
      weaponIds: ['weapon_sword_iron', 'weapon_bow_fire'],
      specialSkillId: 'skill_inferno_ascension', // must be stripped for regular
    });

    expect(applied.name).toBe('Sky Duelist');
    expect(player.buildName).toBe('Sky Duelist');
    expect(player.skinTone).toBe('#C68E64');
    expect(player.clothColor).toBe('#33486B');
    expect(player.hairColor).toBe('#1C1B1E');
    expect(player.hairAssetKey).toBe('hair_topknot');
    expect(player.facialHairAssetKey).toBe('facial_hair_moustache');
    expect(player.helmAssetKey).toBe('gear_helm_iron');
    expect(player.capeAssetKey).toBe('gear_cape_cloak');
    expect(player.specialSkillId).toBe('');
    expect(resolvePlayerAllowedWeapons(player)).toEqual([
      'weapon_unarmed',
      'weapon_sword_iron',
      'weapon_bow_fire',
    ]);
    // Un-equipped weapon_bow_wood falls back to first loadout weapon.
    expect(sanitizeWeaponForPlayer(player, 'weapon_bow_wood')).toBe('weapon_unarmed');
    expect(sanitizeWeaponForPlayer(player, 'weapon_bow_fire')).toBe('weapon_bow_fire');
  });

  it('supports Mage build skill sync and class fallback reset', () => {
    const player = new PlayerSchema();
    applyBuildToPlayerSchema(player, {
      name: 'Pyromancer',
      classType: 'mage',
      weaponIds: ['weapon_mage_hands'],
      specialSkillId: 'skill_inferno_ascension',
    });

    expect(player.buildType).toBe('mage');
    expect(player.weaponId).toBe('weapon_mage_hands');
    expect(player.weaponStyle).toBe('mage_hand');
    expect(player.specialSkillId).toBe('skill_inferno_ascension');

    applyClassFallbackToPlayerSchema(player, 'regular');
    expect(player.buildType).toBe('regular');
    expect(player.weaponId).toBe('weapon_unarmed');
    expect(player.specialSkillId).toBe('');
    expect(player.loadoutWeaponsCsv).toBe('');
  });
});
