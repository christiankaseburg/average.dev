import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAME_TYPE,
  GAME_MODE_DEFINITIONS,
  GAME_MODE_REGISTRY,
  GAME_TYPES,
  clampMaxPlayersForMode,
  getGameModeDefinition,
  isValidGameType,
} from './gameModeRegistry';
import {
  BUILDABLE_REGISTRY,
  canAffordBuildable,
  computeRefundResources,
} from './buildableRegistry';

describe('gameModeRegistry', () => {
  it('registers battle_royale, zombie_defense, and playground with expected defaults and caps', () => {
    expect(GAME_TYPES).toEqual(['battle_royale', 'zombie_defense', 'playground']);
    expect(DEFAULT_GAME_TYPE).toBe('battle_royale');
    expect(GAME_MODE_DEFINITIONS.length).toBe(3);

    const br = GAME_MODE_REGISTRY.battle_royale;
    expect(br.minPlayersToStart).toBe(2);
    expect(br.maxPlayersOptions).toEqual([2, 4, 8, 12, 16]);
    expect(br.defaultMaxPlayers).toBe(16);
    expect(br.allowFriendlyFire).toBe(true);
    expect(br.builderMode).toBe('disabled');
    expect(br.mapVariant).toBe('arena');
    expect(br.usesWaves).toBe(false);
    expect(br.supportsPlaygroundTools).toBe(false);
    expect(br.allowDropInJoin).toBe(false);
    expect(br.arenaSize).toBe(60);

    const zd = GAME_MODE_REGISTRY.zombie_defense;
    expect(zd.minPlayersToStart).toBe(1);
    expect(zd.maxPlayersOptions).toEqual([1, 2, 3, 4]);
    expect(zd.defaultMaxPlayers).toBe(4);
    expect(zd.maxPlayersCap).toBe(4);
    expect(zd.allowFriendlyFire).toBe(false);
    expect(zd.builderMode).toBe('resource_gated');
    expect(zd.mapVariant).toBe('survival');
    expect(zd.usesWaves).toBe(true);
    expect(zd.supportsPlaygroundTools).toBe(false);
    expect(zd.allowDropInJoin).toBe(false);
    expect(zd.arenaSize).toBe(80);

    const pg = GAME_MODE_REGISTRY.playground;
    expect(pg.minPlayersToStart).toBe(1);
    expect(pg.maxPlayersOptions).toEqual([1, 2, 4, 8]);
    expect(pg.defaultMaxPlayers).toBe(4);
    expect(pg.maxPlayersCap).toBe(8);
    expect(pg.allowFriendlyFire).toBe(true);
    expect(pg.builderMode).toBe('sandbox');
    expect(pg.mapVariant).toBe('survival');
    expect(pg.usesWaves).toBe(false);
    expect(pg.supportsPlaygroundTools).toBe(true);
    expect(pg.allowDropInJoin).toBe(true);
    expect(pg.arenaSize).toBe(80);
  });

  it('validates game type strings and falls back safely', () => {
    expect(isValidGameType('battle_royale')).toBe(true);
    expect(isValidGameType('zombie_defense')).toBe(true);
    expect(isValidGameType('playground')).toBe(true);
    expect(isValidGameType('capture_the_flag')).toBe(false);
    expect(isValidGameType(null)).toBe(false);
    expect(getGameModeDefinition('zombie_defense').label).toBe('Zombie Defense');
    expect(getGameModeDefinition('playground').label).toBe('Playground');
  });

  it('clamps maxPlayers to each mode bounds', () => {
    expect(clampMaxPlayersForMode('battle_royale', 1)).toBe(2);
    expect(clampMaxPlayersForMode('battle_royale', 12)).toBe(12);
    expect(clampMaxPlayersForMode('battle_royale', undefined)).toBe(16);
    expect(clampMaxPlayersForMode('battle_royale', 999)).toBe(64);

    expect(clampMaxPlayersForMode('zombie_defense', 0)).toBe(1);
    expect(clampMaxPlayersForMode('zombie_defense', 1)).toBe(1);
    expect(clampMaxPlayersForMode('zombie_defense', 16)).toBe(4);
    expect(clampMaxPlayersForMode('zombie_defense', undefined)).toBe(4);

    expect(clampMaxPlayersForMode('playground', 0)).toBe(1);
    expect(clampMaxPlayersForMode('playground', 4)).toBe(4);
    expect(clampMaxPlayersForMode('playground', 20)).toBe(8);
    expect(clampMaxPlayersForMode('playground', undefined)).toBe(4);
  });

  it('checks buildable affordability and refunds resources accurately', () => {
    const fence = BUILDABLE_REGISTRY.wood_fence;
    const wall = BUILDABLE_REGISTRY.limestone_wall;

    expect(canAffordBuildable(fence, { wood: 1, stone: 5 })).toBe(false);
    expect(canAffordBuildable(fence, { wood: 2, stone: 0 })).toBe(true);
    expect(canAffordBuildable(wall, { wood: 10, stone: 2 })).toBe(false);
    expect(canAffordBuildable(wall, { wood: 0, stone: 3 })).toBe(true);

    expect(computeRefundResources(fence, 1)).toEqual({ wood: 2, stone: 0 });
    expect(computeRefundResources(fence, 0.5)).toEqual({ wood: 1, stone: 0 });
    expect(computeRefundResources(wall, 0.5)).toEqual({ wood: 0, stone: 1 });
  });
});
