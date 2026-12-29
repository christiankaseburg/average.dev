export const DEFAULT_GAME_MAP_ID = 'greek_wilderness';

export const PLAYGROUND_DEFAULT_MAP_ID = 'uv_playground';

export const DEFAULT_GAME_MODE = 'survivor' as const;

/**
 * Canonical engine limits and frame budgets for Palisade maps, multiplayer rooms,
 * wave NPC spawning, building, and WebGL rendering.
 */
export const MAP_GAME_LIMITS = {
  minMapSize: 32,
  defaultSurvivorMapSize: 80,
  maxMapSize: 128,
  defaultVisualOuterMargin: 28,
  maxVisualOuterMargin: 32,
  defaultMaxPlayers: 8,
  hardMaxPlayers: 12,
  recommendedMaxActiveNpcs: 32,
  hardMaxActiveNpcs: 48,
  maxStructuresPerRoom: 250,
  maxInstancedMapProps: 600,
  targetDrawCalls: 200,
  targetTriangles: 200_000,
  targetFrameTimeMs: 16.6,
} as const;
