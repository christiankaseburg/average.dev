import { describe, expect, it } from 'vitest';
import type { BufferAttribute } from 'three';
import { boxWithWorldUVs } from './boxGeometry';

describe('boxWithWorldUVs', () => {
  it('scales UVs by the face size in metres', () => {
    const g = boxWithWorldUVs(10, 2, 40, 2);
    const uv = g.getAttribute('uv') as BufferAttribute;
    const maxOf = (face: number, axis: 'x' | 'y'): number => {
      let max = 0;
      for (let i = 0; i < 4; i += 1) max = Math.max(max, axis === 'x' ? uv.getX(face * 4 + i) : uv.getY(face * 4 + i));
      return max;
    };
    // +x face: depth (40) × height (2) → 20 × 1 repeats
    expect(maxOf(0, 'x')).toBeCloseTo(20, 6);
    expect(maxOf(0, 'y')).toBeCloseTo(1, 6);
    // +y face: width (10) × depth (40) → 5 × 20 repeats
    expect(maxOf(2, 'x')).toBeCloseTo(5, 6);
    expect(maxOf(2, 'y')).toBeCloseTo(20, 6);
    g.dispose();
  });
});
