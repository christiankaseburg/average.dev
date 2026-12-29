import { describe, expect, it } from 'vitest';
import { assignPlayerColor, PLAYER_BOX_COLORS } from './constants';

describe('player constants helpers', () => {
  it('assigns deterministic colors and wraps past palette length', () => {
    expect(assignPlayerColor(0)).toBe(PLAYER_BOX_COLORS[0]);
    expect(assignPlayerColor(PLAYER_BOX_COLORS.length)).toBe(PLAYER_BOX_COLORS[0]);
    expect(assignPlayerColor(-3)).toBe(PLAYER_BOX_COLORS[0]);
  });
});
