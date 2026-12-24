import { describe, expect, it } from 'vitest';
import { joystickVector, mapKeysToMove, quantize } from './inputMapping';

describe('mapKeysToMove', () => {
  it('returns zero with no keys', () => {
    expect(mapKeysToMove(new Set())).toEqual({ moveX: 0, moveZ: 0 });
  });

  it('maps W/up to -Z and D/right to +X', () => {
    expect(mapKeysToMove(new Set(['KeyW']))).toEqual({ moveX: 0, moveZ: -1 });
    expect(mapKeysToMove(new Set(['ArrowUp']))).toEqual({ moveX: 0, moveZ: -1 });
    expect(mapKeysToMove(new Set(['KeyD']))).toEqual({ moveX: 1, moveZ: 0 });
    expect(mapKeysToMove(new Set(['KeyS']))).toEqual({ moveX: 0, moveZ: 1 });
    expect(mapKeysToMove(new Set(['ArrowLeft']))).toEqual({ moveX: -1, moveZ: 0 });
  });

  it('normalizes diagonals', () => {
    const v = mapKeysToMove(new Set(['KeyW', 'KeyD']));
    expect(Math.hypot(v.moveX, v.moveZ)).toBeCloseTo(1, 6);
    expect(v.moveX).toBeGreaterThan(0);
    expect(v.moveZ).toBeLessThan(0);
  });

  it('cancels opposite keys', () => {
    expect(mapKeysToMove(new Set(['KeyA', 'KeyD']))).toEqual({ moveX: 0, moveZ: 0 });
  });

  it('rotates by camera yaw', () => {
    const v = mapKeysToMove(new Set(['KeyW']), Math.PI / 2);
    expect(v.moveX).toBeCloseTo(-1, 6);
    expect(v.moveZ).toBeCloseTo(0, 6);
  });
});

describe('joystickVector', () => {
  it('is zero inside the dead zone', () => {
    expect(joystickVector(2, 2, 50, 0.2)).toEqual({ moveX: 0, moveZ: 0 });
  });

  it('clamps to the unit disc', () => {
    const v = joystickVector(500, 0, 50, 0.1);
    expect(v.moveX).toBeCloseTo(1, 6);
    expect(Math.hypot(v.moveX, v.moveZ)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('keeps direction and is analog between dead zone and edge', () => {
    const half = joystickVector(0, 30, 60, 0);
    expect(half.moveX).toBe(0);
    expect(half.moveZ).toBeCloseTo(0.5, 6);
    const diag = joystickVector(-100, -100, 50, 0.1);
    expect(Math.hypot(diag.moveX, diag.moveZ)).toBeCloseTo(1, 6);
    expect(diag.moveX).toBeLessThan(0);
    expect(diag.moveZ).toBeLessThan(0);
  });

  it('handles an invalid radius', () => {
    expect(joystickVector(10, 10, 0)).toEqual({ moveX: 0, moveZ: 0 });
  });
});

describe('quantize', () => {
  it('rounds to 2 decimals and never returns -0', () => {
    expect(quantize(0.12345)).toBe(0.12);
    expect(Object.is(quantize(-0.001), 0)).toBe(true);
  });
});
