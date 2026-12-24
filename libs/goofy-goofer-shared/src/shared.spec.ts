import { describe, expect, it } from 'vitest';
import { mergeScores, placementsToEntries, rankTotals } from './scoring';
import {
  CANDY_CANE_DASH,
  CANDY_CHECKPOINTS,
  CANDY_SWEEPERS,
  allCandyHazards,
  candyStartSpawns,
  checkpointIndexFor,
  createCandyColliders,
  sweeperBalls,
} from './layouts/candyCaneDash';
import {
  FROSTY_DROP_PRESETS,
  FROSTY_TILES,
  createFrostyColliders,
  frostyDropInterval,
  frostySpawnPoints,
  getFrostyDropPreset,
} from './layouts/frostyTiles';
import {
  gameSettingCompositeKey,
  isValidMinigameSetting,
  normalizeGameSettings,
  resolveGameSetting,
} from './minigameSettings';
import { CHARACTER_IDS, CHARACTER_REGISTRY } from './characters';
import { MINIGAME_IDS, MINIGAME_REGISTRY, normalizeTournamentPlaylist } from './minigames';
import { TIMINGS } from './constants';
import { createBody } from './physics/body';
import { stepPlayer } from './physics/step';

describe('tournament playlist and auto-retry constants', () => {
  it('deduplicates, validates, and orders custom tournament playlists', () => {
    expect(
      normalizeTournamentPlaylist(['feast_square', 'bad_id', 'frosty_tiles', 'frosty_tiles']),
    ).toEqual(['frosty_tiles', 'feast_square']);
    expect(normalizeTournamentPlaylist([])).toEqual([]);
    expect(normalizeTournamentPlaylist(null)).toEqual([]);
    expect(TIMINGS.minAutoRetrySeconds).toBe(5);
  });
});

describe('scoring', () => {
  it('awards 4/3/2/1 by placement', () => {
    const entries = placementsToEntries([['a'], ['b'], ['c'], ['d']]);
    expect(entries.map((e) => e.points)).toEqual([4, 3, 2, 1]);
    expect(entries.map((e) => e.placement)).toEqual([1, 2, 3, 4]);
  });

  it('ties share the higher value and skip following ranks', () => {
    const entries = placementsToEntries([['a', 'b'], ['c'], ['d']]);
    expect(entries.find((e) => e.sessionId === 'a')?.points).toBe(4);
    expect(entries.find((e) => e.sessionId === 'b')?.points).toBe(4);
    expect(entries.find((e) => e.sessionId === 'c')?.placement).toBe(3);
    expect(entries.find((e) => e.sessionId === 'c')?.points).toBe(2);
    expect(entries.find((e) => e.sessionId === 'd')?.points).toBe(1);
  });

  it('merges and ranks totals', () => {
    let totals = mergeScores({}, placementsToEntries([['a'], ['b']]));
    totals = mergeScores(totals, placementsToEntries([['b'], ['a']]));
    expect(totals).toEqual({ a: 7, b: 7 });
    expect(rankTotals(totals)).toEqual([['a', 'b']]);
    expect(rankTotals({ a: 3, b: 9, c: 3 })).toEqual([['b'], ['a', 'c']]);
  });
});

describe('registries', () => {
  it('has five unique characters with complete definitions', () => {
    expect(CHARACTER_IDS).toHaveLength(5);
    expect(new Set(CHARACTER_IDS).size).toBe(5);
    for (const id of CHARACTER_IDS) {
      expect(CHARACTER_REGISTRY[id].id).toBe(id);
      expect(CHARACTER_REGISTRY[id].modelKey).toMatch(/^character_/);
    }
  });

  it('has a definition for every minigame', () => {
    for (const id of MINIGAME_IDS) expect(MINIGAME_REGISTRY[id].id).toBe(id);
  });
});

describe('frosty tiles layout', () => {
  it('has unique tile ids and spawns that land on tiles', () => {
    const colliders = createFrostyColliders();
    expect(colliders).toHaveLength(FROSTY_TILES.gridSize ** 2);
    expect(new Set(colliders.map((c) => c.id)).size).toBe(colliders.length);
    for (const spawn of frostySpawnPoints()) {
      const body = createBody(spawn.x, 1, spawn.z);
      for (let i = 0; i < 30; i += 1) stepPlayer(body, { moveX: 0, moveZ: 0, jump: false }, colliders, 1 / 30, i / 30);
      expect(body.grounded).toBe(true);
    }
  });

  it('drop interval ramps down and clamps', () => {
    expect(frostyDropInterval(0)).toBeCloseTo(FROSTY_TILES.startDropInterval);
    expect(frostyDropInterval(1000)).toBeCloseTo(FROSTY_TILES.endDropInterval);
    expect(frostyDropInterval(30)).toBeLessThan(frostyDropInterval(10));
  });

  it('supports Slow, Normal, Fast, and Chaos drop presets and validates settings', () => {
    const slow = getFrostyDropPreset('slow');
    const normal = getFrostyDropPreset('normal');
    const fast = getFrostyDropPreset('fast');
    const chaos = getFrostyDropPreset('chaos');
    expect(slow.firstDropDelaySeconds).toBeGreaterThan(normal.firstDropDelaySeconds);
    expect(fast.firstDropDelaySeconds).toBeLessThan(normal.firstDropDelaySeconds);
    expect(chaos.firstDropDelaySeconds).toBeLessThan(fast.firstDropDelaySeconds);
    expect(frostyDropInterval(0, chaos)).toBeLessThan(frostyDropInterval(0, fast));
    expect(frostyDropInterval(0, fast)).toBeLessThan(frostyDropInterval(0, normal));
    expect(getFrostyDropPreset('unknown')).toEqual(FROSTY_DROP_PRESETS.normal);

    expect(isValidMinigameSetting('frosty_tiles', 'dropSpeed', 'chaos')).toBe(true);
    expect(isValidMinigameSetting('frosty_tiles', 'dropSpeed', 'ludicrous')).toBe(false);
    expect(isValidMinigameSetting('candy_cane_dash', 'dropSpeed', 'fast')).toBe(false);
    expect(resolveGameSetting(undefined, 'frosty_tiles', 'dropSpeed')).toBe('normal');
    expect(
      resolveGameSetting({ [gameSettingCompositeKey('frosty_tiles', 'dropSpeed')]: 'fast' }, 'frosty_tiles', 'dropSpeed'),
    ).toBe('fast');
    expect(
      normalizeGameSettings({
        'frosty_tiles:dropSpeed': 'chaos',
        'frosty_tiles:dropSpeed_bad': 'fast',
        'candy_cane_dash:dropSpeed': 'fast',
      }),
    ).toEqual({ 'frosty_tiles:dropSpeed': 'chaos' });
  });
});

describe('candy cane dash layout', () => {
  it('has spawns on the ground and checkpoints on ground slabs', () => {
    const colliders = createCandyColliders();
    const spawns = [
      ...candyStartSpawns(),
      ...CANDY_CHECKPOINTS.map((c) => ({ x: c.spawnX, y: 0, z: c.spawnZ })),
    ];
    for (const spawn of spawns) {
      const body = createBody(spawn.x, 0.5, spawn.z);
      for (let i = 0; i < 30; i += 1) stepPlayer(body, { moveX: 0, moveZ: 0, jump: false }, colliders, 1 / 30, i / 30);
      expect(body.grounded).toBe(true);
    }
  });

  it('keeps sweepers inside the course bounds and sweeps in a circle', () => {
    for (const cfg of CANDY_SWEEPERS) {
      expect(cfg.z).toBeGreaterThan(CANDY_CANE_DASH.endZ);
      for (const t of [0, 1, 2.5]) {
        const [a, b] = sweeperBalls(cfg, t);
        if (a.kind === 'sphere' && b.kind === 'sphere') {
          expect(Math.hypot(a.x - cfg.x, a.z - cfg.z)).toBeCloseTo(cfg.armLength, 5);
          expect(a.x + b.x).toBeCloseTo(2 * cfg.x, 5);
        }
      }
    }
    expect(allCandyHazards(0).length).toBe(CANDY_SWEEPERS.length * 4 + 3);
  });

  it('resolves checkpoint indices from z', () => {
    expect(checkpointIndexFor(0)).toBe(0);
    expect(checkpointIndexFor(-45)).toBe(1);
    expect(checkpointIndexFor(-100)).toBe(2);
  });
});
