import { describe, expect, it } from 'vitest';
import { SIM_DT } from '../constants';
import {
  DEFAULT_FEAST_MAP_ID,
  FEAST_MAPS,
  HOLIDAY_SQUARE,
  createFeastColliders,
  generateFeastItemPlacements,
  getFeastMap,
} from '../layouts/feastMaps';
import {
  FEAST_CONFIG,
  FEAST_ITEMS,
  canEatItem,
  canEatPlayer,
  createFeastBody,
  feastDashCooldown,
  feastEatRadius,
  feastPlayerEatBonus,
  feastScaleForScore,
  feastSpeedMultiplier,
  feastTierForScore,
  stepFeastPlayer,
  triggerFeastDash,
} from './index';

describe('feast progression', () => {
  it('advances tiers monotonically and grows scale up to maxScale', () => {
    expect(feastTierForScore(0)).toBe(1);
    expect(feastTierForScore(7)).toBe(1);
    expect(feastTierForScore(8)).toBe(2);
    expect(feastTierForScore(24)).toBe(3);
    expect(feastTierForScore(55)).toBe(4);

    const s0 = feastScaleForScore(0);
    const s2 = feastScaleForScore(10);
    const s4 = feastScaleForScore(60);
    const sMax = feastScaleForScore(10_000);
    expect(s0).toBe(1);
    expect(s2).toBeGreaterThan(s0);
    expect(s4).toBeGreaterThan(s2);
    expect(sMax).toBeLessThanOrEqual(FEAST_CONFIG.maxScale);
  });

  it('keeps small players faster with shorter dash cooldowns than giants', () => {
    expect(feastSpeedMultiplier(0, false)).toBeGreaterThan(feastSpeedMultiplier(80, false));
    expect(feastSpeedMultiplier(0, true)).toBeGreaterThan(feastSpeedMultiplier(0, false));
    expect(feastDashCooldown(0)).toBeLessThan(feastDashCooldown(80));
    expect(feastEatRadius(10, true)).toBeGreaterThan(feastEatRadius(10, false));
  });

  it('gates items by tier and always allows golden_star', () => {
    expect(canEatItem(0, 'peppermint')).toBe(true);
    expect(canEatItem(0, 'golden_star')).toBe(true);
    expect(canEatItem(0, 'cocoa_mug')).toBe(false);
    expect(canEatItem(8, 'cocoa_mug')).toBe(true);
    expect(canEatItem(8, 'bumper_snowman')).toBe(false);
    expect(canEatItem(24, 'bumper_snowman')).toBe(true);
    expect(canEatItem(24, 'gingerbread_house')).toBe(false);
    expect(canEatItem(55, 'gingerbread_house')).toBe(true);
  });

  it('enforces PvP grace period, minimum advantage, and score ratio', () => {
    expect(canEatPlayer(50, 0, 1)).toBe(false);
    expect(canEatPlayer(5, 0, 10)).toBe(false);
    expect(canEatPlayer(10, 9, 10)).toBe(false);
    expect(canEatPlayer(10, 2, 10)).toBe(true);
    expect(canEatPlayer(50, 40, 10)).toBe(true);
    expect(feastPlayerEatBonus(20)).toBeGreaterThanOrEqual(FEAST_CONFIG.pvpBonusBase);
  });
});

describe('feast dash & boundary physics', () => {
  it('triggers dash, enforces cooldown, and keeps players inside the fence', () => {
    const map = getFeastMap(DEFAULT_FEAST_MAP_ID);
    const colliders = createFeastColliders(map);
    const body = createFeastBody(0, 0, 0, 0);

    expect(triggerFeastDash(body, 1, 1, 0)).toBe(true);
    expect(triggerFeastDash(body, 1.1, 1, 0)).toBe(false);
    expect(body.vx).toBeCloseTo(FEAST_CONFIG.dashSpeed, 4);

    // Push straight toward all four walls for several seconds and confirm containment.
    const dirs: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let now = 1;
    for (const [mx, mz] of dirs) {
      body.x = 0;
      body.z = 0;
      body.feastScore = 60;
      for (let i = 0; i < 180; i += 1) {
        now += SIM_DT;
        stepFeastPlayer(body, { moveX: mx, moveZ: mz, jump: i % 30 === 0 }, colliders, SIM_DT, now);
      }
      expect(Math.abs(body.x)).toBeLessThan(map.halfExtent);
      expect(Math.abs(body.z)).toBeLessThan(map.halfExtent);
    }
  });
});

describe('feast maps registry & randomized scatter', () => {
  function seededRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  it('scatters unique, non-overlapping items inside the fence and clear of obstacles/spawns', () => {
    expect(FEAST_MAPS[DEFAULT_FEAST_MAP_ID]).toBe(HOLIDAY_SQUARE);
    expect(getFeastMap('unknown')).toBe(HOLIDAY_SQUARE);

    const a = generateFeastItemPlacements(HOLIDAY_SQUARE, seededRng(11));
    const b = generateFeastItemPlacements(HOLIDAY_SQUARE, seededRng(99));
    expect(a.length).toBeGreaterThan(50);
    expect(new Set(a.map((i) => i.id)).size).toBe(a.length);

    // Different seeds produce different organic layouts.
    expect(a[0].x !== b[0].x || a[0].z !== b[0].z).toBe(true);

    for (let i = 0; i < a.length; i += 1) {
      const item = a[i];
      const spec = FEAST_ITEMS[item.kind];
      expect(spec).toBeDefined();
      expect(Math.abs(item.x) + spec.radius).toBeLessThan(HOLIDAY_SQUARE.halfExtent);
      expect(Math.abs(item.z) + spec.radius).toBeLessThan(HOLIDAY_SQUARE.halfExtent);
      for (const obs of HOLIDAY_SQUARE.obstacles) {
        expect(Math.hypot(item.x - obs.x, item.z - obs.z)).toBeGreaterThanOrEqual(obs.radius + spec.radius);
      }
      for (const spawn of HOLIDAY_SQUARE.spawns) {
        expect(Math.hypot(item.x - spawn.x, item.z - spawn.z)).toBeGreaterThanOrEqual(2.2);
      }
      for (let j = i + 1; j < a.length; j += 1) {
        const other = a[j];
        const minGap = spec.radius + FEAST_ITEMS[other.kind].radius + 0.25;
        expect(Math.hypot(item.x - other.x, item.z - other.z)).toBeGreaterThanOrEqual(minGap);
      }
    }
  });

  it('blocks players from passing through the giant center Christmas tree obstacle', () => {
    const colliders = createFeastColliders(HOLIDAY_SQUARE);
    const tree = HOLIDAY_SQUARE.obstacles[0];
    const body = createFeastBody(-6, 0, 0, Math.PI / 2);
    let now = 0;
    for (let i = 0; i < 120; i += 1) {
      now += SIM_DT;
      stepFeastPlayer(body, { moveX: 1, moveZ: 0, jump: false }, colliders, SIM_DT, now);
    }
    expect(Math.hypot(body.x - tree.x, body.z - tree.z)).toBeGreaterThanOrEqual(tree.radius);
  });
});
