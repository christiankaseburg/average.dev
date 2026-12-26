import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS, PLAYER_BOX_COLORS, PLAYER_BOX_CONFIG, UV_MAP_CONFIG } from './constants';
import {
  assignPlayerColor,
  computePlayerSpawnPosition,
  sanitizeDisplayName,
} from './spawning';

describe('palisade-shared spawning helpers', () => {
  it('spawns player 0 at map center seated on the ground plane', () => {
    expect(computePlayerSpawnPosition(0)).toEqual({
      x: 0,
      y: PLAYER_BOX_CONFIG.yOffset,
      z: 0,
    });
  });

  it('produces unique in-bounds spawn positions for a full room', () => {
    const halfBound = UV_MAP_CONFIG.size / 2;
    const positions = Array.from({ length: MAX_PLAYERS }, (_, i) => computePlayerSpawnPosition(i));

    for (let i = 0; i < positions.length; i += 1) {
      const a = positions[i];
      expect(a.y).toBe(PLAYER_BOX_CONFIG.yOffset);
      expect(Math.abs(a.x)).toBeLessThan(halfBound);
      expect(Math.abs(a.z)).toBeLessThan(halfBound);

      for (let j = i + 1; j < positions.length; j += 1) {
        const b = positions[j];
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        expect(dist).toBeGreaterThan(PLAYER_BOX_CONFIG.width);
      }
    }
  });

  it('assigns deterministic colors and wraps past palette length', () => {
    expect(assignPlayerColor(0)).toBe(PLAYER_BOX_COLORS[0]);
    expect(assignPlayerColor(PLAYER_BOX_COLORS.length)).toBe(PLAYER_BOX_COLORS[0]);
    expect(assignPlayerColor(-3)).toBe(PLAYER_BOX_COLORS[0]);
  });

  it('sanitizes display names with fallback and length cap', () => {
    expect(sanitizeDisplayName(undefined, 'Settler')).toBe('Settler');
    expect(sanitizeDisplayName('   ', 'Settler')).toBe('Settler');
    expect(sanitizeDisplayName('  Sir   Alden  ', 'Settler')).toBe('Sir Alden');
    expect(sanitizeDisplayName('A'.repeat(40), 'Settler', 12)).toBe('A'.repeat(12));
  });
});
