import { describe, expect, it } from 'vitest';
import {
  computeStructureSellRefund,
  getStructureDefinition,
  getUpgradeDefinition,
  TD_SELL_REFUND_ACTIVE_RATIO,
  TD_SELL_REFUND_PREP_RATIO,
  TOWER_DEFENSE_BUILDABLE_STRUCTURES,
} from './structureSpec';

describe('structureSpec 3-tier upgrades & refunds', () => {
  it('exposes strictly 9 buildable TD structures across 3 tiers (wall, tower, gate)', () => {
    expect(TOWER_DEFENSE_BUILDABLE_STRUCTURES.map((s) => s.id)).toEqual([
      'wood_wall',
      'wood_tower',
      'wood_gate',
      'maritime_wall',
      'coastal_watchtower',
      'citadel_gate',
      'enchanted_wall',
      'arcane_watchtower',
      'arcane_gate',
    ]);
  });

  it('ensures every upgrade step is strictly cheaper than direct purchase of the next tier', () => {
    const chains = [
      ['wood_wall', 'maritime_wall', 'enchanted_wall'],
      ['wood_tower', 'coastal_watchtower', 'arcane_watchtower'],
      ['wood_gate', 'citadel_gate', 'arcane_gate'],
    ];

    for (const [t1, t2, t3] of chains) {
      const d1 = getStructureDefinition(t1)!;
      const d2 = getStructureDefinition(t2)!;
      const d3 = getStructureDefinition(t3)!;

      expect(d1.tier).toBe(1);
      expect(d2.tier).toBe(2);
      expect(d3.tier).toBe(3);

      expect(getUpgradeDefinition(t1)?.id).toBe(t2);
      expect(getUpgradeDefinition(t2)?.id).toBe(t3);
      expect(getUpgradeDefinition(t3)).toBeUndefined();

      expect(d1.upgradeGoldCost).toBeDefined();
      expect(d2.upgradeGoldCost).toBeDefined();
      expect(d1.upgradeGoldCost!).toBeLessThan(d2.goldCost!);
      expect(d2.upgradeGoldCost!).toBeLessThan(d3.goldCost!);
      expect(d1.maxHp!).toBeLessThan(d2.maxHp!);
      expect(d2.maxHp!).toBeLessThan(d3.maxHp!);
    }
  });

  it('computes prep and active wave sell refunds accurately', () => {
    const wall = getStructureDefinition('wood_wall')!;
    expect(computeStructureSellRefund(wall, true)).toBe(
      Math.round(wall.goldCost! * TD_SELL_REFUND_PREP_RATIO)
    );
    expect(computeStructureSellRefund(wall, false)).toBe(
      Math.round(wall.goldCost! * TD_SELL_REFUND_ACTIVE_RATIO)
    );
  });
});
