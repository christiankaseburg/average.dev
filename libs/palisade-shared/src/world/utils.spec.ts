import { describe, expect, it } from 'vitest';
import { normalizeYaw, sanitizeDisplayName } from './utils';

describe('palisade-shared world utils', () => {
  it('normalizes yaw to [-PI, PI] and handles non-finite inputs', () => {
    expect(normalizeYaw(Math.PI * 3)).toBeCloseTo(Math.PI, 5);
    expect(normalizeYaw(-Math.PI * 2)).toBeCloseTo(0, 5);
    expect(normalizeYaw(Number.NaN)).toBe(0);
    expect(normalizeYaw(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('sanitizes display names with fallback and length cap', () => {
    expect(sanitizeDisplayName(undefined, 'Settler')).toBe('Settler');
    expect(sanitizeDisplayName('   ', 'Settler')).toBe('Settler');
    expect(sanitizeDisplayName('  Sir   Alden  ', 'Settler')).toBe('Sir Alden');
    expect(sanitizeDisplayName('A'.repeat(40), 'Settler', 12)).toBe('A'.repeat(12));
  });
});
