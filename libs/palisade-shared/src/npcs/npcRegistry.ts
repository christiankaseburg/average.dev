import type { NpcArchetypeDefinition } from './types';

/**
 * Central extensible registry of all Palisade NPC archetypes (tower defenders,
 * wave attackers, bosses, and training dummies).
 */
export const NPC_ARCHETYPE_REGISTRY: Readonly<Record<string, NpcArchetypeDefinition>> = {
  npc_tower_archer: {
    id: 'npc_tower_archer',
    name: 'Tower Archer',
    role: 'defender',
    assetKey: 'npc_tower_archer',
    description:
      'Garrisoned watchtower defender built on the base character rig. Fires arrows over palisade walls at approaching monsters.',
    maxHp: 200,
    moveSpeed: 0,
    collisionRadius: 0.35,
    hitRadius: 0.45,
    hitHeight: 1.7,
    aggroRadiusMeters: 18,
    leashRadiusMeters: 18,
    attackRangeMeters: 18,
    attackDamage: 26,
    structureDamageMultiplier: 0,
    attackCooldownSeconds: 1.35,
    attackReleaseOffsetSeconds: 0.45,
    projectileId: 'wood_arrow',
    animations: {
      idle: 'Idle',
      attack: 'Attack_Bow_Shot',
    },
  },
  npc_raider_goblin: {
    id: 'npc_raider_goblin',
    name: 'Goblin Raider',
    role: 'attacker',
    assetKey: 'npc_raider_goblin',
    description:
      'Fast horned skirmisher that rushes through open mazes and swarms nearby players or the Keep.',
    maxHp: 75,
    moveSpeed: 4.3,
    collisionRadius: 0.38,
    hitRadius: 0.46,
    hitHeight: 1.5,
    aggroRadiusMeters: 6.5,
    leashRadiusMeters: 11.0,
    attackRangeMeters: 1.35,
    attackDamage: 10,
    structureDamageMultiplier: 1.0,
    attackCooldownSeconds: 1.15,
    attackReleaseOffsetSeconds: 0.42,
    animations: {
      idle: 'Idle',
      move: 'Run',
      attack: 'Attack_1',
      death: 'Death',
    },
  },
  npc_siege_brute: {
    id: 'npc_siege_brute',
    name: 'Siege Brute',
    role: 'attacker',
    assetKey: 'npc_siege_brute',
    description:
      'Armored battering-maul breacher with heavy HP and bonus damage against gates, walls, and towers.',
    maxHp: 170,
    moveSpeed: 3.0,
    collisionRadius: 0.48,
    hitRadius: 0.58,
    hitHeight: 1.95,
    aggroRadiusMeters: 6.0,
    leashRadiusMeters: 10.0,
    attackRangeMeters: 1.65,
    attackDamage: 18,
    structureDamageMultiplier: 1.75,
    attackCooldownSeconds: 1.55,
    attackReleaseOffsetSeconds: 0.56,
    animations: {
      idle: 'Idle',
      move: 'Run',
      attack: 'Attack_1',
      death: 'Death',
    },
  },
  npc_minotaur_boss: {
    id: 'npc_minotaur_boss',
    name: 'Minotaur Warlord',
    role: 'boss',
    assetKey: 'npc_minotaur_boss',
    description:
      'Towering horned boss armed with an obsidian greataxe and the Molten Seismic Slam shader AoE special attack.',
    maxHp: 900,
    moveSpeed: 2.8,
    collisionRadius: 0.72,
    hitRadius: 0.85,
    hitHeight: 2.85,
    aggroRadiusMeters: 8.5,
    leashRadiusMeters: 14.0,
    attackRangeMeters: 2.3,
    attackDamage: 28,
    structureDamageMultiplier: 2.0,
    attackCooldownSeconds: 1.7,
    attackReleaseOffsetSeconds: 0.58,
    specialAttack: {
      id: 'minotaur_seismic_slam',
      label: 'Molten Seismic Slam',
      clipName: 'Special_Attack',
      shaderEffectId: 'boss_seismic_slam',
      cooldownSeconds: 9.0,
      windupSeconds: 0.72,
      durationSeconds: 1.85,
      rangeMeters: 5.5,
      radiusMeters: 4.5,
      damage: 35,
      structureDamageMultiplier: 2.5,
      colorPrimary: '#ff5a1f',
      colorSecondary: '#fbbf24',
    },
    animations: {
      idle: 'Idle',
      move: 'Run',
      attack: 'Attack_1',
      special: 'Special_Attack',
      death: 'Death',
    },
  },
  training_dummy: {
    id: 'training_dummy',
    name: 'Training Dummy',
    role: 'dummy',
    assetKey: '',
    description: 'Stationary practice target for testing melee combos and projectiles.',
    maxHp: 100,
    moveSpeed: 0,
    collisionRadius: 0.42,
    hitRadius: 0.52,
    hitHeight: 1.7,
    aggroRadiusMeters: 0,
    leashRadiusMeters: 0,
    attackRangeMeters: 0,
    attackDamage: 0,
    structureDamageMultiplier: 0,
    attackCooldownSeconds: 99,
    attackReleaseOffsetSeconds: 0,
    animations: {
      idle: 'Idle',
      attack: 'Idle',
    },
  },
};

export const NPC_ARCHETYPE_LIST: readonly NpcArchetypeDefinition[] =
  Object.values(NPC_ARCHETYPE_REGISTRY);

export function getNpcArchetype(id: string): NpcArchetypeDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(NPC_ARCHETYPE_REGISTRY, id)
    ? NPC_ARCHETYPE_REGISTRY[id]
    : undefined;
}

export function getNpcArchetypeByAssetKey(
  assetKey: string
): NpcArchetypeDefinition | undefined {
  return NPC_ARCHETYPE_LIST.find((entry) => entry.assetKey === assetKey);
}
