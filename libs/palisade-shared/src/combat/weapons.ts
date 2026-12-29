import {
  getCombatWeaponProfile,
  isWeaponStyle,
  type WeaponStyle,
} from '../player/combat';
import type { WeaponId } from './types';

export interface WeaponVisualEffectSpec {
  readonly emissiveColor?: string;
  readonly emissiveIntensity?: number;
  readonly nockedArrowColor?: string;
  readonly nockedArrowEmissive?: string;
  readonly stringColor?: string;
  readonly shaderEffectId?: string;
  readonly accentColor?: string;
}

export interface WeaponDefinition {
  readonly id: WeaponId;
  readonly style: WeaponStyle;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly mainHandAssetKey: string | null;
  readonly offHandAssetKey: string | null;
  readonly projectileId: string | null;
  readonly behaviorId: 'melee' | 'bow_draw' | 'spell_cast';
  readonly vfx?: WeaponVisualEffectSpec;
}

export const WEAPON_IDS: readonly WeaponId[] = [
  'weapon_unarmed',
  'weapon_sword_iron',
  'weapon_bow_wood',
  'weapon_bow_fire',
  'weapon_mage_hands',
];

export const WEAPON_CATALOG: Readonly<Record<WeaponId, WeaponDefinition>> = {
  weapon_unarmed: {
    id: 'weapon_unarmed',
    style: 'unarmed',
    label: 'Fists',
    shortLabel: 'Fist',
    description: 'Fast bare-handed 2-hit punch combo.',
    mainHandAssetKey: null,
    offHandAssetKey: null,
    projectileId: null,
    behaviorId: 'melee',
  },
  weapon_sword_iron: {
    id: 'weapon_sword_iron',
    style: 'sword',
    label: 'Iron Arming Sword',
    shortLabel: 'Sword',
    description: 'Balanced 2-hit steel slash combo with wide arc.',
    mainHandAssetKey: getCombatWeaponProfile('sword').mainHandAssetKey,
    offHandAssetKey: getCombatWeaponProfile('sword').offHandAssetKey,
    projectileId: null,
    behaviorId: 'melee',
  },
  weapon_bow_wood: {
    id: 'weapon_bow_wood',
    style: 'bow',
    label: 'Ashwood Bow',
    shortLabel: 'Bow',
    description: 'Curved recurve bow firing classic wood arrows.',
    mainHandAssetKey: null,
    offHandAssetKey: 'weapon_bow_wood',
    projectileId: 'wood_arrow',
    behaviorId: 'bow_draw',
  },
  weapon_bow_fire: {
    id: 'weapon_bow_fire',
    style: 'bow',
    label: 'Ember Recurve Bow',
    shortLabel: 'Fire Bow',
    description: 'Molten bow that ignites nocked arrows and fires explosive fire arrows.',
    mainHandAssetKey: null,
    offHandAssetKey: 'weapon_bow_fire',
    projectileId: 'fire_arrow',
    behaviorId: 'bow_draw',
    vfx: {
      emissiveColor: '#FF5A1F',
      emissiveIntensity: 0.72,
      nockedArrowColor: '#EA580C',
      nockedArrowEmissive: '#FDE047',
      stringColor: '#FDE047',
      shaderEffectId: 'fire_arrow_burst',
      accentColor: '#F97316',
    },
  },
  weapon_mage_hands: {
    id: 'weapon_mage_hands',
    style: 'mage_hand',
    label: 'Arcane Hands',
    shortLabel: 'Mage',
    description: 'Bare-handed 2-hit arcane orb casting combo.',
    mainHandAssetKey: null,
    offHandAssetKey: null,
    projectileId: 'arcane_orb',
    behaviorId: 'spell_cast',
    vfx: {
      emissiveColor: '#38BDF8',
      emissiveIntensity: 0.65,
      shaderEffectId: 'arcane_orb_burst',
      accentColor: '#38BDF8',
    },
  },
};

export function isWeaponId(value: unknown): value is WeaponId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(WEAPON_CATALOG, value)
  );
}

export function getWeaponDefinition(id: string | undefined | null): WeaponDefinition | undefined {
  if (!id || !isWeaponId(id)) {
    return undefined;
  }
  return WEAPON_CATALOG[id];
}

export function getDefaultWeaponIdForStyle(style?: WeaponStyle): WeaponId {
  switch (isWeaponStyle(style) ? style : 'unarmed') {
    case 'sword':
      return 'weapon_sword_iron';
    case 'bow':
      return 'weapon_bow_wood';
    case 'mage_hand':
      return 'weapon_mage_hands';
    case 'unarmed':
    default:
      return 'weapon_unarmed';
  }
}

export function resolveWeaponDefinition(
  weaponId?: string | null,
  fallbackStyle?: WeaponStyle
): WeaponDefinition {
  return (
    getWeaponDefinition(weaponId) ??
    WEAPON_CATALOG[getDefaultWeaponIdForStyle(fallbackStyle)]
  );
}
