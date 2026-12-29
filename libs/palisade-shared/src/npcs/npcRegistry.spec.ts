import { describe, expect, it } from 'vitest';
import { getAssetDefinition } from '../assets';
import {
  NPC_ARCHETYPE_LIST,
  getNpcArchetype,
  getNpcArchetypeByAssetKey,
} from './npcRegistry';
import { DEFAULT_SURVIVOR_WAVES, getWaveDefinition } from './waves';

describe('npcRegistry & waves', () => {
  it('registers all survivor NPC archetypes with matching asset keys', () => {
    expect(NPC_ARCHETYPE_LIST.length).toBeGreaterThanOrEqual(5);

    for (const id of [
      'npc_tower_archer',
      'npc_raider_goblin',
      'npc_siege_brute',
      'npc_minotaur_boss',
    ]) {
      const arch = getNpcArchetype(id);
      expect(arch).toBeDefined();
      expect(getAssetDefinition(arch!.assetKey)).toBeDefined();
      expect(getNpcArchetypeByAssetKey(arch!.assetKey)?.id).toBe(id);
    }

    const boss = getNpcArchetype('npc_minotaur_boss');
    expect(boss?.role).toBe('boss');
    expect(boss?.maxHp).toBeGreaterThan(255);
    expect(boss?.specialAttack?.shaderEffectId).toBe('boss_seismic_slam');
    expect(getNpcArchetype('toString')).toBeUndefined();
  });

  it('returns authored waves 1..3 and generates escalating endless waves beyond wave 3', () => {
    expect(DEFAULT_SURVIVOR_WAVES.length).toBe(3);
    expect(getWaveDefinition(1).groups[0].archetypeId).toBe('npc_raider_goblin');
    expect(
      getWaveDefinition(3).groups.some((g) => g.archetypeId === 'npc_minotaur_boss')
    ).toBe(true);

    const wave4 = getWaveDefinition(4);
    expect(wave4.waveNumber).toBe(4);
    expect(wave4.groups.length).toBeGreaterThanOrEqual(2);

    const wave6 = getWaveDefinition(6);
    expect(wave6.groups.some((g) => g.archetypeId === 'npc_minotaur_boss')).toBe(true);
  });
});
