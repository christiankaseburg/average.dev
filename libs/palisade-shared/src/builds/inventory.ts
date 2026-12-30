import type { SkillId } from '../combat/skills';
import type { WeaponId } from '../combat/types';
import type { CharacterBuildType } from '../player/combat';
import type { BuildGearSlotId } from './types';

export type InventoryItemCategory = 'weapon' | 'gear' | 'skill';

export interface InventoryItemDefinition {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly category: InventoryItemCategory;
  readonly slot?: BuildGearSlotId | 'weapon' | 'skill';
  readonly assetKey?: string;
  readonly weaponId?: WeaponId;
  readonly skillId?: SkillId;
  readonly requiredClass?: CharacterBuildType;
  readonly rarity: 'starter' | 'special';
}

export const INVENTORY_ITEM_CATALOG: readonly InventoryItemDefinition[] = [
  // Weapons
  {
    id: 'weapon_sword_iron',
    label: 'Iron Arming Sword',
    description: 'Balanced one-handed medieval sword with crossguard.',
    category: 'weapon',
    slot: 'weapon',
    assetKey: 'weapon_sword_iron',
    weaponId: 'weapon_sword_iron',
    requiredClass: 'regular',
    rarity: 'starter',
  },
  {
    id: 'weapon_bow_wood',
    label: 'Ashwood Bow',
    description: 'Curved ashwood recurve bow firing standard wooden arrows.',
    category: 'weapon',
    slot: 'weapon',
    assetKey: 'weapon_bow_wood',
    weaponId: 'weapon_bow_wood',
    requiredClass: 'regular',
    rarity: 'starter',
  },
  {
    id: 'weapon_bow_fire',
    label: 'Ember Recurve Bow',
    description: 'Molten-inlaid bow that ignites arrows for explosive splash damage.',
    category: 'weapon',
    slot: 'weapon',
    assetKey: 'weapon_bow_fire',
    weaponId: 'weapon_bow_fire',
    requiredClass: 'regular',
    rarity: 'special',
  },

  // Wearable Gear
  {
    id: 'gear_helm_iron',
    label: 'Iron Nasal Helm',
    description: 'Burnished iron medieval helm with nose guard (hides hair).',
    category: 'gear',
    slot: 'helm',
    assetKey: 'gear_helm_iron',
    rarity: 'special',
  },
  {
    id: 'gear_body_tunic',
    label: 'Quilted Tunic',
    description: 'Sturdy linen and leather tunic with cuffed sleeves.',
    category: 'gear',
    slot: 'body',
    assetKey: 'gear_body_tunic',
    rarity: 'starter',
  },
  {
    id: 'gear_legs_trousers',
    label: 'Woven Trousers',
    description: 'Fitted medieval trousers replacing the default subligaculum.',
    category: 'gear',
    slot: 'legs',
    assetKey: 'gear_legs_trousers',
    rarity: 'starter',
  },
  {
    id: 'gear_boots_leather',
    label: 'Leather Boots',
    description: 'Cuffed leather boots protecting feet and ankles.',
    category: 'gear',
    slot: 'boots',
    assetKey: 'gear_boots_leather',
    rarity: 'starter',
  },
  {
    id: 'gear_gloves_leather',
    label: 'Leather Gloves',
    description: 'Fitted leather gauntlets for grip and protection.',
    category: 'gear',
    slot: 'gloves',
    assetKey: 'gear_gloves_leather',
    rarity: 'starter',
  },
  {
    id: 'gear_belt_leather',
    label: 'Leather Belt',
    description: 'Weathered waist belt with bronze buckle and side pouch.',
    category: 'gear',
    slot: 'belt',
    assetKey: 'gear_belt_leather',
    rarity: 'starter',
  },
  {
    id: 'gear_cape_cloak',
    label: 'Traveler Cape',
    description: 'Shoulder-clasped crimson wool cloak.',
    category: 'gear',
    slot: 'cape',
    assetKey: 'gear_cape_cloak',
    rarity: 'special',
  },

  // Special Skills
  {
    id: 'skill_inferno_ascension',
    label: 'Inferno Ascension',
    description: 'Mage special skill: levitate and unleash a cataclysmic solar comet.',
    category: 'skill',
    slot: 'skill',
    skillId: 'skill_inferno_ascension',
    requiredClass: 'mage',
    rarity: 'special',
  },
];

/**
 * Default shared inventory granted to every account for development & testing.
 * Special items are grouped at the bottom so they can be removed cleanly later
 * when progression/loot unlocks are wired to a backend database.
 */
export const STARTER_INVENTORY_ITEM_IDS: readonly string[] = [
  // Core starter gear & weapons
  'weapon_sword_iron',
  'weapon_bow_wood',
  'gear_body_tunic',
  'gear_legs_trousers',
  'gear_boots_leather',
  'gear_gloves_leather',
  'gear_belt_leather',
  // Special items included by default for now (easy to move to unlocks later)
  'weapon_bow_fire',
  'gear_helm_iron',
  'gear_cape_cloak',
  'skill_inferno_ascension',
];

const INVENTORY_ITEM_MAP = new Map<string, InventoryItemDefinition>(
  INVENTORY_ITEM_CATALOG.map((item) => [item.id, item])
);

export function getInventoryItem(id: string): InventoryItemDefinition | undefined {
  return INVENTORY_ITEM_MAP.get(id);
}

export function getInventoryItemsByCategory(
  category: InventoryItemCategory
): readonly InventoryItemDefinition[] {
  return INVENTORY_ITEM_CATALOG.filter((item) => item.category === category);
}

export function getInventoryGearForSlot(
  slot: BuildGearSlotId
): readonly InventoryItemDefinition[] {
  return INVENTORY_ITEM_CATALOG.filter(
    (item) => item.category === 'gear' && item.slot === slot
  );
}
