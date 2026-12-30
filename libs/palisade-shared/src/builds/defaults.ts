import {
  DEFAULT_CHARACTER_HAIR_COLOR,
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
} from '../assets/catalog';
import type {
  BuildAppearance,
  BuildGearLoadout,
  PlayerBuild,
  PlayerBuildPayload,
} from './types';

export const EMPTY_BUILD_GEAR: BuildGearLoadout = {
  helm: null,
  body: null,
  legs: null,
  boots: null,
  gloves: null,
  belt: null,
  cape: null,
};

export const DEFAULT_BUILD_APPEARANCE: BuildAppearance = {
  skinTone: DEFAULT_CHARACTER_SKIN_COLOR,
  clothColor: DEFAULT_SUBLIGACULUM_COLOR,
  hairColor: DEFAULT_CHARACTER_HAIR_COLOR,
  hairAssetKey: null,
  facialHairAssetKey: null,
};

export const DEFAULT_FALLBACK_REGULAR_BUILD: PlayerBuild = {
  id: 'default-regular',
  name: 'Default Warrior',
  classType: 'regular',
  appearance: DEFAULT_BUILD_APPEARANCE,
  gear: EMPTY_BUILD_GEAR,
  weaponIds: ['weapon_unarmed', 'weapon_sword_iron', 'weapon_bow_wood'],
  specialSkillId: null,
  updatedAt: 0,
};

export function createStarterBuilds(nowMs = Date.now()): PlayerBuild[] {
  return [
    {
      id: 'starter-warrior',
      name: 'Iron Vanguard',
      classType: 'regular',
      appearance: {
        ...DEFAULT_BUILD_APPEARANCE,
        hairAssetKey: 'hair_short_crop',
      },
      gear: {
        helm: null,
        body: 'gear_body_tunic',
        legs: 'gear_legs_trousers',
        boots: 'gear_boots_leather',
        gloves: 'gear_gloves_leather',
        belt: 'gear_belt_leather',
        cape: null,
      },
      weaponIds: ['weapon_unarmed', 'weapon_sword_iron', 'weapon_bow_wood'],
      specialSkillId: null,
      updatedAt: nowMs,
    },
    {
      id: 'starter-mage',
      name: 'Arcane Pyromancer',
      classType: 'mage',
      appearance: {
        ...DEFAULT_BUILD_APPEARANCE,
        hairColor: '#1C1B1E',
        hairAssetKey: 'hair_swept_warrior',
      },
      gear: {
        helm: null,
        body: 'gear_body_tunic',
        legs: 'gear_legs_trousers',
        boots: 'gear_boots_leather',
        gloves: null,
        belt: 'gear_belt_leather',
        cape: 'gear_cape_cloak',
      },
      weaponIds: ['weapon_mage_hands'],
      specialSkillId: 'skill_inferno_ascension',
      updatedAt: nowMs,
    },
  ];
}

export function toPlayerBuildPayload(build: PlayerBuild): PlayerBuildPayload {
  return {
    name: build.name,
    classType: build.classType,
    appearance: { ...build.appearance },
    gear: { ...build.gear },
    weaponIds: [...build.weaponIds],
    specialSkillId: build.specialSkillId,
  };
}
