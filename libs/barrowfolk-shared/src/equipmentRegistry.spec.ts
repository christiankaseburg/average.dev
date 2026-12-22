import { describe, expect, it } from 'vitest';
import { COMBAT_CONSTANTS } from './constants';
import {
  ALL_EQUIPMENT_SLOTS,
  ARMOR_SLOTS,
  BASE_CLOTHING_SLOTS,
  EQUIPMENT_MESH_MAP,
  EQUIPMENT_SLOT_META,
  GEAR_SLOT_DEFINITIONS,
  WEAPON_DEFINITIONS,
  WEAPON_MESH_MAP,
  WEAPON_META,
  canUseWeaponWithLoadout,
  computeDamageReduction,
  countLootableItems,
  createDefaultLoadout,
  createEmptyLoadout,
  hasLootableGear,
  isRemovableGearSlot,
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
    expect(loadout.quiver).toBe(false);
    expect(loadout.helm).toBe(false);
    expect(loadout.cape).toBe(false);
    expect(loadout.bodyArmor).toBe(false);
    expect(loadout.legArmor).toBe(false);

    loadout.bodyArmor = true;
    expect(DEFAULT_EQUIPMENT_LOADOUT.bodyArmor).toBe(false);
  });

  it('maps every equipment slot to GLB mesh names and metadata', () => {
    const expectedSlots: EquipmentSlot[] = [...ALL_EQUIPMENT_SLOTS];

    expect(Object.keys(EQUIPMENT_MESH_MAP).sort()).toEqual([...expectedSlots].sort());
    expect(Object.keys(EQUIPMENT_SLOT_META).sort()).toEqual([...expectedSlots].sort());
    expect(EQUIPMENT_MESH_MAP.quiver).toEqual(['Quiver']);
    expect(EQUIPMENT_MESH_MAP.helm).toEqual(['Helm']);
    expect(EQUIPMENT_MESH_MAP.cape).toEqual(['Cape']);
    expect(EQUIPMENT_MESH_MAP.bodyArmor).toEqual(['Body Armor']);
    expect(EQUIPMENT_MESH_MAP.legArmor).toEqual(['Legs Armor']);
    expect(EQUIPMENT_SLOT_META.quiver.isArmor).toBe(false);
    expect(EQUIPMENT_SLOT_META.helm.isArmor).toBe(true);
    expect(EQUIPMENT_SLOT_META.cape.isArmor).toBe(true);
    expect(EQUIPMENT_SLOT_META.bodyArmor.isArmor).toBe(true);
    expect(EQUIPMENT_SLOT_META.legArmor.isArmor).toBe(true);
    for (const slot of expectedSlots) {
      expect(EQUIPMENT_MESH_MAP[slot].length).toBeGreaterThan(0);
      expect(EQUIPMENT_SLOT_META[slot].label.length).toBeGreaterThan(0);
      expect(EQUIPMENT_SLOT_META[slot].description.length).toBeGreaterThan(0);
    }
  });

  it('defines weapon animations, combat styles, and projectile configs', () => {
    const expectedWeapons: WeaponType[] = ['unarmed', 'sword', 'bow', 'hatchet', 'pickaxe'];

    expect(Object.keys(WEAPON_MESH_MAP).sort()).toEqual([...expectedWeapons].sort());
    expect(Object.keys(WEAPON_META).sort()).toEqual([...expectedWeapons].sort());
    expect(Object.keys(WEAPON_DEFINITIONS).sort()).toEqual([...expectedWeapons].sort());

    expect(WEAPON_DEFINITIONS.unarmed.attackStyle).toBe('melee');
    expect(WEAPON_DEFINITIONS.unarmed.animations.primary).toBe('punch');
    expect(WEAPON_DEFINITIONS.sword.attackStyle).toBe('melee');
    expect(WEAPON_DEFINITIONS.sword.animations.primary).toBe('sword');
    expect(WEAPON_DEFINITIONS.bow.attackStyle).toBe('charged_ranged');
    expect(WEAPON_DEFINITIONS.bow.requiresQuiver).toBe(true);
    expect(WEAPON_DEFINITIONS.bow.animations.charge).toBe('bow_draw');
    expect(WEAPON_DEFINITIONS.bow.animations.release).toBe('bow_release');
    expect(WEAPON_DEFINITIONS.bow.projectile?.kind).toBe('arrow');
    expect(WEAPON_MESH_MAP.bow).toEqual(['Bow', 'default_arrow']);
    expect(WEAPON_DEFINITIONS.hatchet.attackStyle).toBe('melee');
    expect(WEAPON_DEFINITIONS.hatchet.harvestBonus?.wood).toBe(2);
    expect(WEAPON_DEFINITIONS.pickaxe.attackStyle).toBe('melee');
    expect(WEAPON_DEFINITIONS.pickaxe.harvestBonus?.stone).toBe(2);
    expect(WEAPON_META.sword.damage).toBe(COMBAT_CONSTANTS.SWORD_DAMAGE);
    for (const weapon of expectedWeapons) {
      expect(WEAPON_DEFINITIONS[weapon].description.length).toBeGreaterThan(0);
    }
  });

  it('includes weapon and every equipment slot in GEAR_SLOT_DEFINITIONS', () => {
    const ids = GEAR_SLOT_DEFINITIONS.map((d) => d.id);
    expect(ids).toContain('weapon');
    for (const slot of ALL_EQUIPMENT_SLOTS) {
      expect(ids).toContain(slot);
    }
    expect(GEAR_SLOT_DEFINITIONS.find((d) => d.id === 'cape')?.category).toBe('armor');
  });

  it('requires an equipped quiver to use the bow', () => {
    const eq = createDefaultLoadout();
    expect(canUseWeaponWithLoadout('sword', eq)).toBe(true);
    expect(canUseWeaponWithLoadout('unarmed', eq)).toBe(true);
    expect(canUseWeaponWithLoadout('bow', eq)).toBe(false);

    eq.quiver = true;
    expect(canUseWeaponWithLoadout('bow', eq)).toBe(true);
  });

  it('computes armor damage reduction from equipped armor slots only', () => {
    const base = createDefaultLoadout();
    expect(computeDamageReduction(base)).toBe(0);

    base.quiver = true;
    expect(computeDamageReduction(base)).toBe(0);

    base.bodyArmor = true;
    expect(computeDamageReduction(base)).toBeCloseTo(
      COMBAT_CONSTANTS.ARMOR_DAMAGE_REDUCTION_PER_PIECE
    );

    for (const slot of ARMOR_SLOTS) {
      base[slot] = true;
    }
    expect(ARMOR_SLOTS).toEqual(['helm', 'bodyArmor', 'legArmor', 'cape']);
    expect(computeDamageReduction(base)).toBeCloseTo(0.6);
  });

  it('allows unequipping all gear slots now that Base Character is full-body and provides empty loadout', () => {
    expect(isRemovableGearSlot('weapon')).toBe(true);
    expect(isRemovableGearSlot('quiver')).toBe(true);
    expect(isRemovableGearSlot('helm')).toBe(true);
    expect(isRemovableGearSlot('cape')).toBe(true);
    expect(isRemovableGearSlot('bodyArmor')).toBe(true);
    expect(isRemovableGearSlot('legArmor')).toBe(true);
    for (const slot of ARMOR_SLOTS) {
      expect(isRemovableGearSlot(slot)).toBe(true);
    }
    for (const slot of BASE_CLOTHING_SLOTS) {
      expect(isRemovableGearSlot(slot)).toBe(true);
    }
    expect(isRemovableGearSlot('pants')).toBe(true);
    expect(isRemovableGearSlot('shoes')).toBe(true);

    const empty = createEmptyLoadout();
    for (const slot of ALL_EQUIPMENT_SLOTS) {
      expect(empty[slot]).toBe(false);
    }
  });

  it('counts lootable weapon, armor, base clothes, and backpack items accurately', () => {
    const emptyPlayer = {
      weapon: 'unarmed' as const,
      equipment: createEmptyLoadout(),
      inventory: [],
    };
    expect(countLootableItems(emptyPlayer)).toBe(0);
    expect(hasLootableGear(emptyPlayer)).toBe(false);

    const starterOnly = {
      weapon: 'unarmed' as const,
      equipment: createDefaultLoadout(),
      inventory: [],
    };
    expect(countLootableItems(starterOnly)).toBe(4);
    expect(hasLootableGear(starterOnly)).toBe(true);

    const fullEq = createDefaultLoadout();
    fullEq.bodyArmor = true;
    fullEq.legArmor = true;
    const gearedPlayer = {
      weapon: 'sword' as const,
      equipment: fullEq,
      inventory: [
        {
          id: 'inv-1',
          kind: 'weapon' as const,
          label: 'Bow',
          weapon: 'bow' as const,
          visualType: 'model' as const,
        },
      ],
    };
    // 1 weapon + 4 starter clothes + 2 armor + 1 backpack item = 8
    expect(countLootableItems(gearedPlayer)).toBe(8);
    expect(hasLootableGear(gearedPlayer)).toBe(true);
  });
});
