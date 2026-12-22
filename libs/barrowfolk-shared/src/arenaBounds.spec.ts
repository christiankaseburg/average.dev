import { describe, expect, it } from 'vitest';
import {
  constrainEntityToArenaBox,
  getArenaHalfBound,
  getArenaWallInset,
  isPointInsideArenaBox,
} from './arenaBounds';
import {
  ARENA_CONTAINMENT_CONSTANTS,
  SURVIVAL_MAP_CONSTANTS,
} from './constants';

describe('arenaBounds', () => {
  it('applies survival wall inset only to the 80m survival/playground arena', () => {
    expect(getArenaWallInset(SURVIVAL_MAP_CONSTANTS.MAP_SIZE)).toBe(
      ARENA_CONTAINMENT_CONSTANTS.SURVIVAL_WALL_INSET
    );
    expect(getArenaWallInset(60)).toBe(0);
    expect(getArenaHalfBound(80, 0.5, getArenaWallInset(80))).toBeCloseTo(39.35);
    expect(getArenaHalfBound(60, 0.5, getArenaWallInset(60))).toBeCloseTo(29.5);
  });

  it('clamps entities inside X/Z walls at every altitude and caps Y ceiling', () => {
    const pos = { x: 45, y: 15, z: -42, vy: 10 };
    const clamped = constrainEntityToArenaBox(pos, 80, 0.5, {
      wallInset: getArenaWallInset(80),
    });

    expect(clamped).toBe(true);
    expect(pos.x).toBeCloseTo(39.35);
    expect(pos.z).toBeCloseTo(-39.35);
    expect(pos.y).toBe(ARENA_CONTAINMENT_CONSTANTS.MAX_PLAYER_Y);
    expect(pos.vy).toBe(0);

    const floorPos = { x: 0, y: -2, z: 0, vy: -5 };
    expect(constrainEntityToArenaBox(floorPos, 80, 0.5)).toBe(true);
    expect(floorPos.y).toBe(0);
    expect(floorPos.vy).toBe(0);

    const insidePos = { x: 5, y: 1.5, z: -5, vy: 2 };
    expect(constrainEntityToArenaBox(insidePos, 80, 0.5)).toBe(false);
    expect(insidePos).toEqual({ x: 5, y: 1.5, z: -5, vy: 2 });
  });

  it('checks whether projectiles and points are inside the 3D containment box', () => {
    const inset = getArenaWallInset(80);
    expect(isPointInsideArenaBox(0, 1.35, 0, 80, inset)).toBe(true);
    expect(isPointInsideArenaBox(39.85, 1.35, 0, 80, inset)).toBe(true);
    expect(isPointInsideArenaBox(39.9, 1.35, 0, 80, inset)).toBe(false);
    expect(isPointInsideArenaBox(0, 12.1, 0, 80, inset)).toBe(false);
    expect(isPointInsideArenaBox(0, -0.1, 0, 80, inset)).toBe(false);
  });
});
