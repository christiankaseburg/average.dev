import type { CharacterBuildType, WeaponStyle } from '../player/combat';
import type { WeaponId } from './types';
import { WEAPON_CATALOG, isWeaponId } from './weapons';

export interface ClassCombatProfile {
  readonly buildType: CharacterBuildType;
  readonly label: string;
  readonly description: string;
  readonly allowedWeaponIds: readonly WeaponId[];
  readonly defaultWeaponId: WeaponId;
  readonly allowedWeaponStyles: readonly WeaponStyle[];
  readonly defaultWeaponStyle: WeaponStyle;
  readonly maxHp: number;
  readonly moveSpeedMultiplier: number;
  readonly damageMultiplier: number;
}

export const BASE_CLASS_PROFILE: Omit<
  ClassCombatProfile,
  'buildType' | 'label' | 'description' | 'allowedWeaponIds' | 'defaultWeaponId' | 'allowedWeaponStyles' | 'defaultWeaponStyle'
> = {
  maxHp: 100,
  moveSpeedMultiplier: 1.0,
  damageMultiplier: 1.0,
};

export function defineClassProfile(
  spec: Pick<
    ClassCombatProfile,
    'buildType' | 'label' | 'description' | 'allowedWeaponIds' | 'defaultWeaponId'
  > &
    Partial<
      Pick<ClassCombatProfile, 'maxHp' | 'moveSpeedMultiplier' | 'damageMultiplier'>
    >
): ClassCombatProfile {
  const uniqueStyles: WeaponStyle[] = [];
  for (const weaponId of spec.allowedWeaponIds) {
    const style = WEAPON_CATALOG[weaponId].style;
    if (!uniqueStyles.includes(style)) {
      uniqueStyles.push(style);
    }
  }
  return {
    ...BASE_CLASS_PROFILE,
    ...spec,
    allowedWeaponStyles: uniqueStyles,
    defaultWeaponStyle: WEAPON_CATALOG[spec.defaultWeaponId].style,
  };
}

export const CLASS_PROFILES: Readonly<Record<CharacterBuildType, ClassCombatProfile>> = {
  regular: defineClassProfile({
    buildType: 'regular',
    label: 'Regular',
    description: 'Melee weapons (fists, sword) & bows including the Ember Recurve Bow.',
    allowedWeaponIds: [
      'weapon_unarmed',
      'weapon_sword_iron',
      'weapon_bow_wood',
      'weapon_bow_fire',
    ],
    defaultWeaponId: 'weapon_unarmed',
  }),
  mage: defineClassProfile({
    buildType: 'mage',
    label: 'Mage',
    description: 'Bare-handed 2-hit arcane orb casting combo.',
    allowedWeaponIds: ['weapon_mage_hands'],
    defaultWeaponId: 'weapon_mage_hands',
  }),
};

export function getClassProfile(buildType: CharacterBuildType): ClassCombatProfile {
  return CLASS_PROFILES[buildType];
}

export function getAllowedWeaponIdsForClass(
  buildType: CharacterBuildType
): readonly WeaponId[] {
  return CLASS_PROFILES[buildType].allowedWeaponIds;
}

export function sanitizeWeaponIdForClass(
  buildType: CharacterBuildType,
  requestedWeaponId: unknown
): WeaponId {
  const profile = CLASS_PROFILES[buildType];
  if (isWeaponId(requestedWeaponId) && profile.allowedWeaponIds.includes(requestedWeaponId)) {
    return requestedWeaponId;
  }
  return profile.defaultWeaponId;
}
