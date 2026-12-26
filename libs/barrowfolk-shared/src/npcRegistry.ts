import type { NpcDefinition, NpcType } from './types';

export const NPC_TYPES: readonly NpcType[] = [
  'harpy_creep',
  'minotaur_boss',
  'gorlock_boss',
] as const;

export const NPC_DEFINITIONS: readonly NpcDefinition[] = [
  {
    id: 'harpy_creep',
    label: 'Harpy Creep',
    description:
      'Winged mythological stalker that rushes fortifications in packs.',
    role: 'creep',
    targetHeight: 1.8,
    modelUrl: '/assets/models/npcs/HarpyCreep.glb',
    baseHealth: 65,
    baseSpeed: 3.6,
    baseDamage: 12,
    attackRange: 1.5,
    attackCooldownMs: 1100,
    radius: 0.55,
  },
  {
    id: 'minotaur_boss',
    label: 'Minotaur Boss',
    description:
      'Towering labyrinth juggernaut that smashes through barricades and heroes alike.',
    role: 'boss',
    targetHeight: 2.8,
    modelUrl: '/assets/models/npcs/MinotaurBoss.glb',
    baseHealth: 180,
    baseSpeed: 2.5,
    baseDamage: 26,
    attackRange: 1.9,
    attackCooldownMs: 1450,
    radius: 0.8,
  },
  {
    id: 'gorlock_boss',
    label: 'Gorlock',
    description:
      'Floating clockwork construct wreathed in counter-rotating gears and sparking celestial arcs.',
    role: 'boss',
    targetHeight: 2.6,
    modelUrl: '/assets/models/npcs/GorlockBoss.glb',
    baseHealth: 220,
    baseSpeed: 2.4,
    baseDamage: 24,
    attackRange: 2.1,
    attackCooldownMs: 1400,
    radius: 0.85,
  },
];

export const NPC_REGISTRY: Readonly<Record<NpcType, NpcDefinition>> =
  Object.fromEntries(NPC_DEFINITIONS.map((def) => [def.id, def])) as Record<
    NpcType,
    NpcDefinition
  >;

export function isValidNpcType(value: unknown): value is NpcType {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(NPC_REGISTRY, value)
  );
}

export function getNpcDefinition(npcType: NpcType): NpcDefinition {
  return NPC_REGISTRY[npcType] ?? NPC_REGISTRY.harpy_creep;
}
