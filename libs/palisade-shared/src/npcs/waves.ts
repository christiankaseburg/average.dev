import type { WaveDefinition } from './types';

export const DEFAULT_INITIAL_PREP_SECONDS = 25;
export const DEFAULT_INTERMISSION_SECONDS = 15;

export const DEFAULT_SURVIVOR_WAVES: readonly WaveDefinition[] = [
  {
    waveNumber: 1,
    title: 'Goblin Vanguard',
    prepSeconds: DEFAULT_INITIAL_PREP_SECONDS,
    groups: [
      { archetypeId: 'npc_raider_goblin', count: 8, spawnIntervalSeconds: 1.2 },
    ],
  },
  {
    waveNumber: 2,
    title: 'Battering Assault',
    prepSeconds: DEFAULT_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_raider_goblin', count: 8, spawnIntervalSeconds: 1.0 },
      { archetypeId: 'npc_siege_brute', count: 4, spawnIntervalSeconds: 2.0 },
    ],
  },
  {
    waveNumber: 3,
    title: 'Wrath of the Minotaur',
    prepSeconds: 20,
    bossAnnouncement: 'The Minotaur Warlord approaches!',
    groups: [
      { archetypeId: 'npc_raider_goblin', count: 6, spawnIntervalSeconds: 1.1 },
      { archetypeId: 'npc_siege_brute', count: 3, spawnIntervalSeconds: 2.2 },
      { archetypeId: 'npc_minotaur_boss', count: 1, spawnIntervalSeconds: 3.0 },
    ],
  },
];

/**
 * Returns the authored wave definition for waves 1..3, or generates an escalating
 * endless wave for waveNumber > 3 so survival runs can continue indefinitely.
 */
export function getWaveDefinition(waveNumber: number): WaveDefinition {
  const safeWave = Math.max(1, Math.floor(waveNumber));
  const authored = DEFAULT_SURVIVOR_WAVES.find((w) => w.waveNumber === safeWave);
  if (authored) {
    return authored;
  }

  const extra = safeWave - DEFAULT_SURVIVOR_WAVES.length;
  const isBossWave = safeWave % 3 === 0;
  const groups = [
    {
      archetypeId: 'npc_raider_goblin',
      count: 8 + extra * 2,
      spawnIntervalSeconds: Math.max(0.55, 1.0 - extra * 0.05),
    },
    {
      archetypeId: 'npc_siege_brute',
      count: 3 + extra,
      spawnIntervalSeconds: Math.max(1.2, 2.0 - extra * 0.08),
    },
  ];
  if (isBossWave) {
    groups.push({
      archetypeId: 'npc_minotaur_boss',
      count: Math.min(3, Math.floor(safeWave / 3)),
      spawnIntervalSeconds: 3.5,
    });
  }

  return {
    waveNumber: safeWave,
    title: isBossWave ? `Boss Onslaught ${safeWave}` : `Endless Tide ${safeWave}`,
    prepSeconds: DEFAULT_INTERMISSION_SECONDS,
    groups,
    ...(isBossWave ? { bossAnnouncement: 'The Minotaur Warlords return!' } : {}),
  };
}
