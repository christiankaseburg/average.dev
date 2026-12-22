import { COMBAT_CONSTANTS } from './constants';
import {
  DEFAULT_EQUIPMENT_LOADOUT,
  type EquipmentLoadout,
  type EquipmentSlot,
  type GearSlotId,
  type PlayerAction,
  type PlayerSnapshot,
  type ProjectileKind,
  type ResourceType,
  type WeaponType,
} from './types';

export const EQUIPMENT_MESH_MAP: Readonly<Record<EquipmentSlot, readonly string[]>> = {
  quiver: ['Quiver'],
  helm: ['Helm'],
  cape: ['Cape'],
  bodyArmor: ['Body Armor'],
  legArmor: ['Legs Armor'],
  shirt: ['Shirt'],
  pants: ['Pants'],
  shoes: ['Shoes'],
  belt: ['Belt'],
};

export const WEAPON_MESH_MAP: Readonly<Record<WeaponType, readonly string[]>> = {
  unarmed: [],
  sword: ['Sword'],
  bow: ['Bow', 'default_arrow'],
  hatchet: ['Hatchet'],
  pickaxe: ['Pickaxe'],
};

export const ALL_EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'quiver',
  'helm',
  'bodyArmor',
  'legArmor',
  'cape',
  'shirt',
  'pants',
  'shoes',
  'belt',
];

export const ARMOR_SLOTS: readonly EquipmentSlot[] = [
  'helm',
  'bodyArmor',
  'legArmor',
  'cape',
];

export const BASE_CLOTHING_SLOTS: readonly EquipmentSlot[] = [
  'shirt',
  'pants',
  'shoes',
  'belt',
];

/**
 * Returns whether a gear slot can be unequipped or dropped.
 * Now that the exported Base Character includes full head-to-toe geometry,
 * every weapon, armor, and clothing slot is freely removable.
 */
export function isRemovableGearSlot(slot: GearSlotId): boolean {
  return slot === 'weapon' || ALL_EQUIPMENT_SLOTS.includes(slot as EquipmentSlot);
}

export interface EquipmentSlotMeta {
  label: string;
  isArmor: boolean;
  description: string;
}

export const EQUIPMENT_SLOT_META: Readonly<Record<EquipmentSlot, EquipmentSlotMeta>> = {
  quiver: {
    label: 'Quiver',
    isArmor: false,
    description: 'Back quiver stocked with arrows. Required to draw and fire a bow.',
  },
  helm: {
    label: 'Helm',
    isArmor: true,
    description: 'Bronze crested helmet shielding the head in combat.',
  },
  cape: {
    label: 'Cape',
    isArmor: true,
    description: 'Woven cloak fastened at the shoulders that flows in motion.',
  },
  bodyArmor: {
    label: 'Body Armor',
    isArmor: true,
    description: 'Reinforced hood, pauldrons, and arm plates shielding the upper body.',
  },
  legArmor: {
    label: 'Leg Armor',
    isArmor: true,
    description: 'Hardened knee guards and wrapped shin plates protecting the legs.',
  },
  shirt: {
    label: 'Shirt',
    isArmor: false,
    description: 'Lightweight tunic worn beneath battle armor.',
  },
  pants: {
    label: 'Pants',
    isArmor: false,
    description: 'Durable field trousers built for running across the barrows.',
  },
  shoes: {
    label: 'Shoes',
    isArmor: false,
    description: 'Laced leather boots providing firm footing in combat.',
  },
  belt: {
    label: 'Belt',
    isArmor: false,
    description: 'Thick strapped belt that keeps gear secured at the waist.',
  },
};

export type GearSlotCategory = 'weapon' | 'quiver' | 'armor' | 'clothing';

export interface GearSlotDefinition {
  id: GearSlotId;
  label: string;
  category: GearSlotCategory;
}

export const GEAR_SLOT_DEFINITIONS: readonly GearSlotDefinition[] = [
  { id: 'weapon', label: 'Weapon', category: 'weapon' },
  { id: 'quiver', label: 'Quiver', category: 'quiver' },
  { id: 'helm', label: 'Helm', category: 'armor' },
  { id: 'bodyArmor', label: 'Body Armor', category: 'armor' },
  { id: 'legArmor', label: 'Leg Armor', category: 'armor' },
  { id: 'cape', label: 'Cape', category: 'armor' },
  { id: 'shirt', label: 'Shirt', category: 'clothing' },
  { id: 'pants', label: 'Pants', category: 'clothing' },
  { id: 'belt', label: 'Belt', category: 'clothing' },
  { id: 'shoes', label: 'Shoes', category: 'clothing' },
];

export type WeaponAttackStyle = 'melee' | 'charged_ranged';

export interface WeaponProjectileConfig {
  kind: ProjectileKind;
  speed: number;
  minSpeed?: number;
  maxSpeed?: number;
  maxChargeMs?: number;
  maxRange: number;
  hitRadius: number;
  spawnHeight: number;
}

export interface WeaponDefinition {
  id: WeaponType;
  label: string;
  description: string;
  attackStyle: WeaponAttackStyle;
  damage: number;
  range: number;
  cooldownMs: number;
  attackDurationMs: number;
  moveSpeedMultiplierWhileAttacking: number;
  animations: {
    primary: PlayerAction;
    charge?: PlayerAction;
    release?: PlayerAction;
  };
  projectile?: WeaponProjectileConfig;
  harvestBonus?: Partial<Record<ResourceType, number>>;
  requiresQuiver?: boolean;
}

export const WEAPON_DEFINITIONS: Readonly<Record<WeaponType, WeaponDefinition>> = {
  unarmed: {
    id: 'unarmed',
    label: 'Unarmed',
    description: 'Close-quarters punch when no weapon is equipped.',
    attackStyle: 'melee',
    damage: COMBAT_CONSTANTS.PUNCH_DAMAGE,
    range: COMBAT_CONSTANTS.PUNCH_RANGE,
    cooldownMs: COMBAT_CONSTANTS.PUNCH_COOLDOWN_MS,
    attackDurationMs: COMBAT_CONSTANTS.PUNCH_COOLDOWN_MS,
    moveSpeedMultiplierWhileAttacking: 0,
    animations: {
      primary: 'punch',
    },
  },
  sword: {
    id: 'sword',
    label: 'Sword',
    description: 'Balanced steel blade delivering high-damage frontal slashes.',
    attackStyle: 'melee',
    damage: COMBAT_CONSTANTS.SWORD_DAMAGE,
    range: COMBAT_CONSTANTS.SWORD_RANGE,
    cooldownMs: COMBAT_CONSTANTS.SWORD_COOLDOWN_MS,
    attackDurationMs: COMBAT_CONSTANTS.SWORD_COOLDOWN_MS,
    moveSpeedMultiplierWhileAttacking: 0,
    animations: {
      primary: 'sword',
    },
  },
  bow: {
    id: 'bow',
    label: 'Bow',
    description: 'Requires an equipped Quiver. Hold attack to draw, release to loose a fast arrow.',
    attackStyle: 'charged_ranged',
    damage: COMBAT_CONSTANTS.BOW_DAMAGE,
    range: COMBAT_CONSTANTS.BOW_RANGE,
    cooldownMs: COMBAT_CONSTANTS.BOW_COOLDOWN_MS,
    attackDurationMs: COMBAT_CONSTANTS.BOW_MAX_RELEASE_MS,
    moveSpeedMultiplierWhileAttacking: 0,
    requiresQuiver: true,
    animations: {
      primary: 'bow_release',
      charge: 'bow_draw',
      release: 'bow_release',
    },
    projectile: {
      kind: 'arrow',
      speed: COMBAT_CONSTANTS.BOW_MAX_ARROW_SPEED,
      minSpeed: COMBAT_CONSTANTS.BOW_MIN_ARROW_SPEED,
      maxSpeed: COMBAT_CONSTANTS.BOW_MAX_ARROW_SPEED,
      maxChargeMs: COMBAT_CONSTANTS.BOW_MAX_CHARGE_MS,
      maxRange: COMBAT_CONSTANTS.BOW_RANGE,
      hitRadius: COMBAT_CONSTANTS.BOW_ARROW_HIT_RADIUS,
      spawnHeight: COMBAT_CONSTANTS.BOW_ARROW_SPAWN_HEIGHT,
    },
  },
  hatchet: {
    id: 'hatchet',
    label: 'Hatchet',
    description: 'Hand axe ideal for chopping wood nodes quickly (2x Wood yield).',
    attackStyle: 'melee',
    damage: COMBAT_CONSTANTS.HATCHET_DAMAGE,
    range: COMBAT_CONSTANTS.HATCHET_RANGE,
    cooldownMs: COMBAT_CONSTANTS.HATCHET_COOLDOWN_MS,
    attackDurationMs: COMBAT_CONSTANTS.HATCHET_COOLDOWN_MS,
    moveSpeedMultiplierWhileAttacking: 0,
    animations: {
      primary: 'chop',
    },
    harvestBonus: {
      wood: 2,
    },
  },
  pickaxe: {
    id: 'pickaxe',
    label: 'Pickaxe',
    description: 'Iron pickaxe ideal for mining stone boulders quickly (2x Stone yield).',
    attackStyle: 'melee',
    damage: COMBAT_CONSTANTS.PICKAXE_DAMAGE,
    range: COMBAT_CONSTANTS.PICKAXE_RANGE,
    cooldownMs: COMBAT_CONSTANTS.PICKAXE_COOLDOWN_MS,
    attackDurationMs: COMBAT_CONSTANTS.PICKAXE_COOLDOWN_MS,
    moveSpeedMultiplierWhileAttacking: 0,
    animations: {
      primary: 'mine',
    },
    harvestBonus: {
      stone: 2,
    },
  },
};

export interface WeaponMeta {
  label: string;
  damage: number;
  range: number;
  cooldownMs: number;
}

export const WEAPON_META: Readonly<Record<WeaponType, WeaponMeta>> = {
  unarmed: {
    label: WEAPON_DEFINITIONS.unarmed.label,
    damage: WEAPON_DEFINITIONS.unarmed.damage,
    range: WEAPON_DEFINITIONS.unarmed.range,
    cooldownMs: WEAPON_DEFINITIONS.unarmed.cooldownMs,
  },
  sword: {
    label: WEAPON_DEFINITIONS.sword.label,
    damage: WEAPON_DEFINITIONS.sword.damage,
    range: WEAPON_DEFINITIONS.sword.range,
    cooldownMs: WEAPON_DEFINITIONS.sword.cooldownMs,
  },
  bow: {
    label: WEAPON_DEFINITIONS.bow.label,
    damage: WEAPON_DEFINITIONS.bow.damage,
    range: WEAPON_DEFINITIONS.bow.range,
    cooldownMs: WEAPON_DEFINITIONS.bow.cooldownMs,
  },
  hatchet: {
    label: WEAPON_DEFINITIONS.hatchet.label,
    damage: WEAPON_DEFINITIONS.hatchet.damage,
    range: WEAPON_DEFINITIONS.hatchet.range,
    cooldownMs: WEAPON_DEFINITIONS.hatchet.cooldownMs,
  },
  pickaxe: {
    label: WEAPON_DEFINITIONS.pickaxe.label,
    damage: WEAPON_DEFINITIONS.pickaxe.damage,
    range: WEAPON_DEFINITIONS.pickaxe.range,
    cooldownMs: WEAPON_DEFINITIONS.pickaxe.cooldownMs,
  },
};

export function createDefaultLoadout(): EquipmentLoadout {
  return { ...DEFAULT_EQUIPMENT_LOADOUT };
}

export function createEmptyLoadout(): EquipmentLoadout {
  return {
    quiver: false,
    helm: false,
    cape: false,
    bodyArmor: false,
    legArmor: false,
    shirt: false,
    pants: false,
    shoes: false,
    belt: false,
  };
}

export function canUseWeaponWithLoadout(
  weapon: WeaponType,
  equipment: Pick<EquipmentLoadout, 'quiver'>
): boolean {
  return !WEAPON_DEFINITIONS[weapon].requiresQuiver || Boolean(equipment.quiver);
}

export function computeDamageReduction(equipment: EquipmentLoadout): number {
  let armorCount = 0;
  for (const slot of ARMOR_SLOTS) {
    if (equipment[slot]) {
      armorCount += 1;
    }
  }
  return Math.min(0.6, armorCount * COMBAT_CONSTANTS.ARMOR_DAMAGE_REDUCTION_PER_PIECE);
}

export type LootablePlayerLike = Pick<
  PlayerSnapshot,
  'weapon' | 'equipment' | 'inventory'
>;

export function countLootableItems(player: LootablePlayerLike): number {
  let count = player.weapon !== 'unarmed' ? 1 : 0;
  for (const slot of ALL_EQUIPMENT_SLOTS) {
    if (player.equipment[slot]) {
      count += 1;
    }
  }
  count += player.inventory.length;
  return count;
}

export function hasLootableGear(player: LootablePlayerLike): boolean {
  return countLootableItems(player) > 0;
}
