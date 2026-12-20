import { describe, expect, it } from 'vitest';
import {
  EQUIPMENT_MESH_MAP,
  WEAPON_MESH_MAP,
  createDefaultLoadout,
} from './equipmentRegistry';
import {
  DEFAULT_EQUIPMENT_LOADOUT,
  type EquipmentSlot,
  type WeaponType,
} from './types';

describe('equipmentRegistry', () => {
  it('returns a fresh default loadout copy matching DEFAULT_EQUIPMENT_LOADOUT', () => {
    const loadout = createDefaultLoadout();

    expect(loadout).toEqual(DEFAULT_EQUIPMENT_LOADOUT);
    expect(loadout).not.toBe(DEFAULT_EQUIPMENT_LOADOUT);
    expect(loadout.shirt).toBe(true);
    expect(loadout.pants).toBe(true);
    expect(loadout.shoes).toBe(true);
    expect(loadout.belt).toBe(true);
    expect(loadout.hood).toBe(false);
    expect(loadout.shoulderArmor).toBe(false);

    loadout.hood = true;
    expect(DEFAULT_EQUIPMENT_LOADOUT.hood).toBe(false);
  });

  it('maps every equipment slot to GLB mesh names', () => {
    const expectedSlots: EquipmentSlot[] = [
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

    expect(Object.keys(EQUIPMENT_MESH_MAP).sort()).toEqual([...expectedSlots].sort());
    expect(EQUIPMENT_MESH_MAP.shinCloth).toEqual(['Shin Cloth', 'Shin Cloth 2']);
    for (const slot of expectedSlots) {
      expect(EQUIPMENT_MESH_MAP[slot].length).toBeGreaterThan(0);
    }
  });

  it('maps every weapon type to its corresponding GLB mesh names', () => {
    const expectedWeapons: WeaponType[] = ['unarmed', 'sword', 'bow'];

    expect(Object.keys(WEAPON_MESH_MAP).sort()).toEqual([...expectedWeapons].sort());
    expect(WEAPON_MESH_MAP.unarmed).toEqual([]);
    expect(WEAPON_MESH_MAP.sword).toEqual(['Sword']);
    expect(WEAPON_MESH_MAP.bow).toEqual(['Bow', 'Arrow Box', 'Arrow1', 'Arrow3.001']);
  });
});
