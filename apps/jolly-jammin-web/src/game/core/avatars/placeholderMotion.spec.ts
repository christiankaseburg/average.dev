import { describe, expect, it } from 'vitest';
import { createMotion, placeholderMotion } from './placeholderMotion';

describe('placeholderMotion', () => {
  it('bobs while running and squashes on jump', () => {
    const m = createMotion();
    placeholderMotion(m, 'run', 0.13, 0);
    expect(m.bobY).toBeGreaterThan(0);
    expect(m.tiltX).toBeGreaterThan(0);
    placeholderMotion(m, 'jump', 0, 0);
    expect(m.scaleY).toBeGreaterThan(1);
    expect(m.scaleXZ).toBeLessThan(1);
  });

  it('spins and lies down when knocked, then rises on getup', () => {
    const m = createMotion();
    placeholderMotion(m, 'knocked', 1, 0.6);
    expect(m.tiltX).toBeCloseTo(-Math.PI / 2, 5);
    expect(m.liftY).toBeGreaterThan(0.3);
    expect(m.spinY).toBeCloseTo(Math.PI * 4, 5);
    placeholderMotion(m, 'getup', 1, 0);
    expect(m.tiltX).toBeCloseTo(-Math.PI / 2, 5);
    placeholderMotion(m, 'getup', 1, 0.6);
    expect(m.tiltX).toBeCloseTo(0, 5);
    expect(m.liftY).toBeCloseTo(0, 5);
  });

  it('resets between states (no leftover values) and handles unknown anim', () => {
    const m = createMotion();
    placeholderMotion(m, 'knocked', 1, 1);
    placeholderMotion(m, '', 0, 0);
    expect(m.tiltX).toBe(0);
    expect(m.spinY).toBe(0);
    expect(m.liftY).toBe(0);
  });
});
