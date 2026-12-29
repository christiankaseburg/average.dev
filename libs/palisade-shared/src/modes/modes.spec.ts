import { describe, expect, it } from 'vitest';
import {
  GAME_MODE_REGISTRY,
  GAME_MODES,
  getGameModeCapabilities,
  getGameModeDescriptor,
} from './registry';

describe('game mode registry', () => {
  it('exposes survivor and sandbox descriptors with consistent capability flags', () => {
    expect(GAME_MODES.map((m) => m.id)).toEqual(['survivor', 'sandbox']);

    const survivor = getGameModeDescriptor('survivor');
    expect(survivor.label).toBe('Survivor');
    expect(survivor.capabilities.allowPvp).toBe(false);
    expect(survivor.capabilities.hasWaves).toBe(true);
    expect(survivor.capabilities.hasCenterBase).toBe(true);
    expect(survivor.capabilities.allowBuilding).toBe(true);

    const sandbox = getGameModeCapabilities('sandbox');
    expect(sandbox.allowPvp).toBe(true);
    expect(sandbox.hasWaves).toBe(false);
    expect(sandbox.hasCenterBase).toBe(false);
    expect(sandbox.allowBuilding).toBe(true);
    expect(GAME_MODE_REGISTRY.sandbox.label).toBe('Sandbox');
  });
});
