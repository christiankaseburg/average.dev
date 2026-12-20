import { COMBAT_CONSTANTS } from './constants';
import {
  DEFAULT_EQUIPMENT_LOADOUT,
  type EquipmentLoadout,
  type EquipmentSlot,
  type GearSlotId,
  type PlayerAction,
  type PlayerSnapshot,
  type ProjectileKind,
  type WeaponType,
} from './types';

export const EQUIPMENT_MESH_MAP: Readonly<Record<EquipmentSlot, readonly string[]>> = {
  hood: ['Hood'],
  shirt: ['Shirt'],
  pants: ['Pants'],
  shoes: ['Shoes'],
  belt: ['Belt'],
  shoulderArmor: ['Shoulder Armor'],
  armArmor: ['Arm Armor'],
  armGuard: ['Arm Guard'],
  kneeGuard: ['Knee Guard'],
  shinCloth: ['Shin Cloth', 'Shin Cloth 2'],
};

export const WEAPON_MESH_MAP: Readonly<Record<WeaponType, readonly string[]>> = {
  unarmed: [],
  sword: ['Sword'],
  bow: ['Bow', 'Arrow Box', 'Arrow1', 'Arrow3.001'],
};

export const ALL_EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'hood',
  'shirt',
  'pants',
  'shoes',
  'belt',
  'shoulderArmor',
  'armArmor',
  'armGuard',
  'kneeGuard',
  'shinCloth',
];

export const ARMOR_SLOTS: readonly EquipmentSlot[] = [
  'hood',
  'shoulderArmor',
  'armArmor',
  'armGuard',
  'kneeGuard',
  'shinCloth',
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
  hood: {
    label: 'Hood',
    isArmor: true,
    description: 'Sturdy woven hood that shields the head and softens incoming blows.',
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
  shoulderArmor: {
    label: 'Shoulder Armor',
    isArmor: true,
    description: 'Reinforced pauldrons guarding the shoulders against sweeping strikes.',
  },
  armArmor: {
    label: 'Arm Armor',
    isArmor: true,
    description: 'Layered plates protecting the upper arms from melee damage.',
  },
  armGuard: {
    label: 'Arm Guard',
    isArmor: true,
    description: 'Riveted bracers that deflect close-range cuts and arrows.',
  },
  kneeGuard: {
    label: 'Knee Guard',
    isArmor: true,
    description: 'Hardened knee caps strapped over trousers for extra defense.',
  },
  shinCloth: {
    label: 'Shin Cloth',
    isArmor: true,
    description: 'Wrapped shin guards offering agile lower-leg protection.',
  },
};

export type GearSlotCategory = 'weapon' | 'armor' | 'clothing';

export interface GearSlotDefinition {
  id: GearSlotId;
  label: string;
  category: GearSlotCategory;
}

export const GEAR_SLOT_DEFINITIONS: readonly GearSlotDefinition[] = [
  { id: 'weapon', label: 'Weapon', category: 'weapon' },
  { id: 'hood', label: 'Hood', category: 'armor' },
  { id: 'shoulderArmor', label: 'Shoulders', category: 'armor' },
  { id: 'armArmor', label: 'Arm Armor', category: 'armor' },
  { id: 'armGuard', label: 'Arm Guard', category: 'armor' },
  { id: 'kneeGuard', label: 'Knee Guard', category: 'armor' },
  { id: 'shinCloth', label: 'Shin Cloth', category: 'armor' },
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
    description: 'Hold attack to draw the string, release to loose a fast arrow.',
    attackStyle: 'charged_ranged',
    damage: COMBAT_CONSTANTS.BOW_DAMAGE,
    range: COMBAT_CONSTANTS.BOW_RANGE,
    cooldownMs: COMBAT_CONSTANTS.BOW_COOLDOWN_MS,
    attackDurationMs: COMBAT_CONSTANTS.BOW_MAX_RELEASE_MS,
    moveSpeedMultiplierWhileAttacking: 0,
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
};

export function createDefaultLoadout(): EquipmentLoadout {
  return { ...DEFAULT_EQUIPMENT_LOADOUT };
}

export function createEmptyLoadout(): EquipmentLoadout {
  return {
    hood: false,
    shirt: false,
    pants: false,
    shoes: false,
    belt: false,
    shoulderArmor: false,
    armArmor: false,
    armGuard: false,
    kneeGuard: false,
    shinCloth: false,
  };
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
