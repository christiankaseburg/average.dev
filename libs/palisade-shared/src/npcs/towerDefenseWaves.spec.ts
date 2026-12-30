import { describe, expect, it } from 'vitest';
import { getNpcArchetype } from './npcRegistry';
import {
  getTowerDefenseWaveDefinition,
  TD_INITIAL_PREP_SECONDS,
  TD_INTERMISSION_SECONDS,
  TD_STARTING_GOLD,
} from './towerDefenseWaves';

describe('towerDefenseWaves', () => {
  it('defines sensible economy and timer constants', () => {
    expect(TD_STARTING_GOLD).toBeGreaterThanOrEqual(260);
    expect(TD_INITIAL_PREP_SECONDS).toBeGreaterThanOrEqual(20);
    expect(TD_INTERMISSION_SECONDS).toBeGreaterThanOrEqual(10);
  });

  it('authors Waves 1-15 with valid NPC archetypes and escalating difficulty', () => {
    let prevTotal = 0;
    for (let wave = 1; wave <= 15; wave++) {
      const def = getTowerDefenseWaveDefinition(wave);
      expect(def.waveNumber).toBe(wave);
      expect(def.groups.length).toBeGreaterThan(0);
      expect(def.hpMultiplier ?? 1).toBeGreaterThanOrEqual(1);
      expect(def.damageMultiplier ?? 1).toBeGreaterThanOrEqual(1);
      expect(def.bountyMultiplier ?? 1).toBeGreaterThanOrEqual(1);

      let total = 0;
      for (const group of def.groups) {
        expect(getNpcArchetype(group.archetypeId)).toBeDefined();
        expect(group.count).toBeGreaterThan(0);
        total += group.count;
      }
      if (wave === 1) {
        expect(total).toBeGreaterThanOrEqual(4);
      }
      prevTotal = Math.max(prevTotal, total);
    }
    expect(prevTotal).toBeGreaterThan(10);
  });

  it('generates deterministic endless waves past Wave 15 with elite waves every 5th wave', () => {
    const w20a = getTowerDefenseWaveDefinition(20);
    const w20b = getTowerDefenseWaveDefinition(20);
    expect(w20a).toEqual(w20b);
    expect(w20a.hpMultiplier).toBeGreaterThan(getTowerDefenseWaveDefinition(15).hpMultiplier);
    expect(w20a.groups.some((g) => g.archetypeId === 'npc_executioner')).toBe(true);

    const w50 = getTowerDefenseWaveDefinition(50);
    expect(w50.hpMultiplier).toBeGreaterThan(w20a.hpMultiplier);
    for (const g of w50.groups) {
      expect(getNpcArchetype(g.archetypeId)).toBeDefined();
    }
  });
});
