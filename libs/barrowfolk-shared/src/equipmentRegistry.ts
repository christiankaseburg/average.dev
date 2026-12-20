import {
  DEFAULT_EQUIPMENT_LOADOUT,
  type EquipmentLoadout,
  type EquipmentSlot,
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

export function createDefaultLoadout(): EquipmentLoadout {
  return { ...DEFAULT_EQUIPMENT_LOADOUT };
}
