import type { ItemId } from '../types';
import { ITEMS } from './constants';

export type ItemIconKey = ItemId;

export interface ItemDefinition {
  id: ItemId;
  name: string;
  iconKey: ItemIconKey;
  charges: number;
  blurb: string;
}

export const ITEM_IDS: readonly ItemId[] = [
  'candy_turbo',
  'present_trap',
  'snowball',
  'triple_turbo',
  'frosty_shield',
  'golden_bell',
];

export const ITEM_REGISTRY: Readonly<Record<ItemId, ItemDefinition>> = {
  candy_turbo: { id: 'candy_turbo', name: 'Candy Cane Turbo', iconKey: 'candy_turbo', charges: 1, blurb: 'Zoom!' },
  present_trap: { id: 'present_trap', name: 'Present Trap', iconKey: 'present_trap', charges: 1, blurb: 'Drop it behind you!' },
  snowball: { id: 'snowball', name: 'Snowball', iconKey: 'snowball', charges: 1, blurb: 'Throw it ahead!' },
  triple_turbo: { id: 'triple_turbo', name: 'Triple Turbo', iconKey: 'triple_turbo', charges: 3, blurb: 'Three zooms!' },
  frosty_shield: { id: 'frosty_shield', name: 'Frosty Shield', iconKey: 'frosty_shield', charges: 1, blurb: 'Blocks one hit!' },
  golden_bell: { id: 'golden_bell', name: 'Golden Bell', iconKey: 'golden_bell', charges: 1, blurb: 'Unstoppable!' },
};

/**
 * Item weights by race position (index 0 = 1st). Players further back get slightly better items:
 * this is the only catch-up help (there is no speed bonus).
 */
export const ITEM_ODDS: Readonly<Record<ItemId, readonly [number, number, number, number]>> = {
  candy_turbo: [25, 30, 30, 20],
  present_trap: [35, 25, 15, 5],
  snowball: [20, 25, 25, 15],
  frosty_shield: [20, 15, 10, 10],
  triple_turbo: [0, 5, 15, 30],
  golden_bell: [0, 0, 5, 20],
};

/** Weighted item roll. Solo races (and `place` 0) use an even table. */
export function rollItem(place: number, racerCount: number, rng: () => number): ItemId {
  const column = racerCount <= 1 || place < 1 ? -1 : Math.min(4, place) - 1;
  const weights = ITEM_IDS.map((id) => (column < 0 ? 1 : ITEM_ODDS[id][column]));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < ITEM_IDS.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) return ITEM_IDS[i];
  }
  return ITEM_IDS[0];
}

export const ITEM_TIMING = ITEMS;
