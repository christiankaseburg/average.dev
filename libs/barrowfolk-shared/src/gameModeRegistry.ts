import { GAME_CONSTANTS, SURVIVAL_MAP_CONSTANTS } from './constants';
import type { GameType } from './types';

export const GAME_TYPES: readonly GameType[] = [
  'battle_royale',
  'zombie_defense',
  'playground',
] as const;

export const DEFAULT_GAME_TYPE: GameType = 'battle_royale';

export type GameModeBuilderPolicy = 'disabled' | 'sandbox' | 'resource_gated';
export type GameModeMapVariant = 'arena' | 'survival';

export interface GameModeDefinition {
  id: GameType;
  label: string;
  description: string;
  minPlayersToStart: number;
  maxPlayersOptions: readonly number[];
  defaultMaxPlayers: number;
  maxPlayersCap: number;
  allowFriendlyFire: boolean;
  builderMode: GameModeBuilderPolicy;
  mapVariant: GameModeMapVariant;
  usesWaves: boolean;
  supportsPlaygroundTools: boolean;
  allowDropInJoin: boolean;
  arenaSize: number;
}

export const GAME_MODE_DEFINITIONS: readonly GameModeDefinition[] = [
  {
    id: 'battle_royale',
    label: 'Battle Royale',
    description:
      'Free-for-all arena combat. Gather weapons and armor and be the last fighter standing.',
    minPlayersToStart: 2,
    maxPlayersOptions: [2, 4, 8, 12, 16],
    defaultMaxPlayers: 16,
    maxPlayersCap: 64,
    allowFriendlyFire: true,
    builderMode: 'disabled',
    mapVariant: 'arena',
    usesWaves: false,
    supportsPlaygroundTools: false,
    allowDropInJoin: false,
    arenaSize: GAME_CONSTANTS.ARENA_SIZE,
  },
  {
    id: 'zombie_defense',
    label: 'Zombie Defense',
    description:
      '1–4 player co-op wave survival. Harvest wood and stone, build fortifications, and survive escalating waves.',
    minPlayersToStart: 1,
    maxPlayersOptions: [1, 2, 3, 4],
    defaultMaxPlayers: 4,
    maxPlayersCap: 4,
    allowFriendlyFire: false,
    builderMode: 'resource_gated',
    mapVariant: 'survival',
    usesWaves: true,
    supportsPlaygroundTools: false,
    allowDropInJoin: false,
    arenaSize: SURVIVAL_MAP_CONSTANTS.MAP_SIZE,
  },
  {
    id: 'playground',
    label: 'Playground',
    description:
      'Drop-in developer sandbox on the 80m wilderness map. Free building, harvestable resources, and NPC/gear spawn tools for testing.',
    minPlayersToStart: 1,
    maxPlayersOptions: [1, 2, 4, 8],
    defaultMaxPlayers: 4,
    maxPlayersCap: 8,
    allowFriendlyFire: true,
    builderMode: 'sandbox',
    mapVariant: 'survival',
    usesWaves: false,
    supportsPlaygroundTools: true,
    allowDropInJoin: true,
    arenaSize: SURVIVAL_MAP_CONSTANTS.MAP_SIZE,
  },
];

export const GAME_MODE_REGISTRY: Readonly<Record<GameType, GameModeDefinition>> =
  Object.fromEntries(
    GAME_MODE_DEFINITIONS.map((def) => [def.id, def])
  ) as Record<GameType, GameModeDefinition>;

export function isValidGameType(value: unknown): value is GameType {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(GAME_MODE_REGISTRY, value)
  );
}

export function getGameModeDefinition(gameType: GameType): GameModeDefinition {
  return GAME_MODE_REGISTRY[gameType] ?? GAME_MODE_REGISTRY[DEFAULT_GAME_TYPE];
}

export function clampMaxPlayersForMode(
  gameType: GameType,
  requested?: number
): number {
  const mode = getGameModeDefinition(gameType);
  const target =
    typeof requested === 'number' && Number.isFinite(requested)
      ? Math.round(requested)
      : mode.defaultMaxPlayers;
  return Math.max(mode.minPlayersToStart, Math.min(mode.maxPlayersCap, target));
}
