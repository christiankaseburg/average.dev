import type { WaveDefinition } from './types';

// TEMPORARY: elevated gold for pathing tests (normal starting gold is 260)
export const TD_STARTING_GOLD = 999999;
export const TD_INITIAL_PREP_SECONDS = 30;
export const TD_INTERMISSION_SECONDS = 16;

export const TOWER_DEFENSE_AUTHORED_WAVES: readonly WaveDefinition[] = [
  {
    waveNumber: 1,
    title: 'Peasant Uprising',
    prepSeconds: TD_INITIAL_PREP_SECONDS,
    groups: [
      { archetypeId: 'npc_peasant_militia', count: 6, spawnIntervalSeconds: 1.35 },
    ],
  },
  {
    waveNumber: 2,
    title: 'Militia & Steel',
    prepSeconds: TD_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_peasant_militia', count: 6, spawnIntervalSeconds: 1.1 },
      { archetypeId: 'npc_footman', count: 3, spawnIntervalSeconds: 1.9 },
    ],
  },
  {
    waveNumber: 3,
    title: 'Skirmisher Volley',
    prepSeconds: TD_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_footman', count: 4, spawnIntervalSeconds: 1.6 },
      { archetypeId: 'npc_crossbowman', count: 3, spawnIntervalSeconds: 2.1 },
    ],
  },
  {
    waveNumber: 4,
    title: 'The Shield Wall',
    prepSeconds: TD_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_tower_shield_bearer', count: 2, spawnIntervalSeconds: 2.8 },
      { archetypeId: 'npc_crossbowman', count: 4, spawnIntervalSeconds: 1.8 },
      { archetypeId: 'npc_peasant_militia', count: 5, spawnIntervalSeconds: 0.9 },
    ],
  },
  {
    waveNumber: 5,
    title: 'The Black Executioner',
    prepSeconds: 20,
    bossAnnouncement: 'An Obsidian Executioner marches on each sector!',
    groups: [
      { archetypeId: 'npc_footman', count: 4, spawnIntervalSeconds: 1.5 },
      { archetypeId: 'npc_executioner', count: 1, spawnIntervalSeconds: 3.0 },
    ],
  },
  {
    waveNumber: 6,
    title: 'Crimson Rush',
    prepSeconds: TD_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_berserker', count: 4, spawnIntervalSeconds: 1.5 },
      { archetypeId: 'npc_peasant_militia', count: 8, spawnIntervalSeconds: 0.8 },
    ],
  },
  {
    waveNumber: 7,
    title: 'Alchemist Coven',
    prepSeconds: TD_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_tower_shield_bearer', count: 3, spawnIntervalSeconds: 2.5 },
      { archetypeId: 'npc_battle_mage', count: 2, spawnIntervalSeconds: 2.8 },
      { archetypeId: 'npc_footman', count: 4, spawnIntervalSeconds: 1.4 },
    ],
  },
  {
    waveNumber: 8,
    title: 'Crossfire Phalanx',
    prepSeconds: TD_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_tower_shield_bearer', count: 4, spawnIntervalSeconds: 2.2 },
      { archetypeId: 'npc_crossbowman', count: 5, spawnIntervalSeconds: 1.4 },
      { archetypeId: 'npc_berserker', count: 3, spawnIntervalSeconds: 1.6 },
    ],
  },
  {
    waveNumber: 9,
    title: 'Plague & Fury',
    prepSeconds: TD_INTERMISSION_SECONDS,
    groups: [
      { archetypeId: 'npc_berserker', count: 5, spawnIntervalSeconds: 1.3 },
      { archetypeId: 'npc_battle_mage', count: 3, spawnIntervalSeconds: 2.4 },
      { archetypeId: 'npc_peasant_militia', count: 10, spawnIntervalSeconds: 0.7 },
    ],
  },
  {
    waveNumber: 10,
    title: 'Twin Executioners',
    prepSeconds: 22,
    bossAnnouncement: 'Twin Obsidian Executioners breach the gates!',
    groups: [
      { archetypeId: 'npc_tower_shield_bearer', count: 3, spawnIntervalSeconds: 2.4 },
      { archetypeId: 'npc_battle_mage', count: 2, spawnIntervalSeconds: 2.6 },
      { archetypeId: 'npc_executioner', count: 2, spawnIntervalSeconds: 3.4 },
    ],
  },
  {
    waveNumber: 11,
    title: 'Iron Vanguard',
    prepSeconds: TD_INTERMISSION_SECONDS,
    hpMultiplier: 1.15,
    damageMultiplier: 1.08,
    bountyMultiplier: 1.1,
    groups: [
      { archetypeId: 'npc_footman', count: 8, spawnIntervalSeconds: 1.1 },
      { archetypeId: 'npc_tower_shield_bearer', count: 4, spawnIntervalSeconds: 2.1 },
      { archetypeId: 'npc_crossbowman', count: 5, spawnIntervalSeconds: 1.4 },
    ],
  },
  {
    waveNumber: 12,
    title: 'Blighted Stampede',
    prepSeconds: TD_INTERMISSION_SECONDS,
    hpMultiplier: 1.25,
    damageMultiplier: 1.12,
    bountyMultiplier: 1.15,
    groups: [
      { archetypeId: 'npc_berserker', count: 6, spawnIntervalSeconds: 1.1 },
      { archetypeId: 'npc_battle_mage', count: 4, spawnIntervalSeconds: 2.0 },
      { archetypeId: 'npc_peasant_militia', count: 12, spawnIntervalSeconds: 0.6 },
    ],
  },
  {
    waveNumber: 13,
    title: 'Siege Chorus',
    prepSeconds: TD_INTERMISSION_SECONDS,
    hpMultiplier: 1.35,
    damageMultiplier: 1.16,
    bountyMultiplier: 1.2,
    groups: [
      { archetypeId: 'npc_tower_shield_bearer', count: 5, spawnIntervalSeconds: 1.9 },
      { archetypeId: 'npc_crossbowman', count: 6, spawnIntervalSeconds: 1.25 },
      { archetypeId: 'npc_battle_mage', count: 3, spawnIntervalSeconds: 2.1 },
      { archetypeId: 'npc_footman', count: 6, spawnIntervalSeconds: 1.1 },
    ],
  },
  {
    waveNumber: 14,
    title: 'Blood Tide',
    prepSeconds: TD_INTERMISSION_SECONDS,
    hpMultiplier: 1.45,
    damageMultiplier: 1.2,
    bountyMultiplier: 1.25,
    groups: [
      { archetypeId: 'npc_berserker', count: 8, spawnIntervalSeconds: 0.95 },
      { archetypeId: 'npc_executioner', count: 1, spawnIntervalSeconds: 3.0 },
      { archetypeId: 'npc_battle_mage', count: 4, spawnIntervalSeconds: 1.9 },
    ],
  },
  {
    waveNumber: 15,
    title: 'Legion of Obsidian',
    prepSeconds: 22,
    hpMultiplier: 1.6,
    damageMultiplier: 1.25,
    bountyMultiplier: 1.3,
    bossAnnouncement: 'The Obsidian Legion assaults all sectors!',
    groups: [
      { archetypeId: 'npc_tower_shield_bearer', count: 5, spawnIntervalSeconds: 1.8 },
      { archetypeId: 'npc_berserker', count: 5, spawnIntervalSeconds: 1.2 },
      { archetypeId: 'npc_battle_mage', count: 3, spawnIntervalSeconds: 2.0 },
      { archetypeId: 'npc_executioner', count: 3, spawnIntervalSeconds: 3.2 },
    ],
  },
];

/**
 * Returns authored Tower Defense waves 1..15, or generates an endless, steadily
 * escalating mixed wave for waveNumber > 15 reusing all 7 TD NPC archetypes.
 */
export function getTowerDefenseWaveDefinition(waveNumber: number): WaveDefinition {
  const safeWave = Math.max(1, Math.floor(waveNumber));
  const authored = TOWER_DEFENSE_AUTHORED_WAVES.find((w) => w.waveNumber === safeWave);
  if (authored) {
    return authored;
  }

  const tier = safeWave - TOWER_DEFENSE_AUTHORED_WAVES.length;
  const isEliteWave = safeWave % 5 === 0;
  const hpMultiplier = Math.round((1.6 + tier * 0.22) * 100) / 100;
  const damageMultiplier = Math.round((1.25 + tier * 0.08) * 100) / 100;
  const bountyMultiplier = Math.round((1.3 + tier * 0.06) * 100) / 100;

  const groups = [
    {
      archetypeId: 'npc_peasant_militia',
      count: Math.min(20, 8 + tier),
      spawnIntervalSeconds: Math.max(0.45, 0.75 - tier * 0.02),
    },
    {
      archetypeId: 'npc_footman',
      count: Math.min(12, 5 + Math.floor(tier * 0.6)),
      spawnIntervalSeconds: Math.max(0.75, 1.15 - tier * 0.03),
    },
    {
      archetypeId: 'npc_tower_shield_bearer',
      count: Math.min(8, 3 + Math.floor(tier / 2)),
      spawnIntervalSeconds: Math.max(1.2, 1.9 - tier * 0.04),
    },
    {
      archetypeId: 'npc_crossbowman',
      count: Math.min(10, 4 + Math.floor(tier * 0.5)),
      spawnIntervalSeconds: Math.max(0.85, 1.3 - tier * 0.03),
    },
    {
      archetypeId: 'npc_berserker',
      count: Math.min(10, 4 + Math.floor(tier * 0.5)),
      spawnIntervalSeconds: Math.max(0.75, 1.2 - tier * 0.03),
    },
    {
      archetypeId: 'npc_battle_mage',
      count: Math.min(6, 2 + Math.floor(tier / 3)),
      spawnIntervalSeconds: Math.max(1.3, 2.0 - tier * 0.04),
    },
    {
      archetypeId: 'npc_executioner',
      count: isEliteWave
        ? Math.min(5, 2 + Math.floor(tier / 4))
        : Math.min(3, Math.floor((tier + 1) / 3)),
      spawnIntervalSeconds: 2.8,
    },
  ].filter((g) => g.count > 0);

  return {
    waveNumber: safeWave,
    title: isEliteWave ? `Endless Onslaught ${safeWave}` : `Endless Siege ${safeWave}`,
    prepSeconds: isEliteWave ? 20 : TD_INTERMISSION_SECONDS,
    groups,
    hpMultiplier,
    damageMultiplier,
    bountyMultiplier,
    ...(isEliteWave
      ? { bossAnnouncement: `Wave ${safeWave}: Elite Obsidian Executioners advance!` }
      : {}),
  };
}
