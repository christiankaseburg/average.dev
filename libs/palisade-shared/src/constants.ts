export const PALISADE_ROOM_NAME = 'palisade_game';

export const MAX_PLAYERS = 8;

export const SIM_RATE_HZ = 20;

export const DEFAULT_API_PORT = 2570;

export const DEFAULT_WEB_PORT = 4203;

export const UV_MAP_CONFIG = {
  size: 32,
  gridSubdivisions: 8,
  tileSize: 4,
  textureSize: 1024,
} as const;

export const PLAYER_BOX_CONFIG = {
  width: 1,
  height: 1,
  depth: 1,
  yOffset: 0.5,
  spawnRadius: 3.5,
} as const;

export const PLAYER_MOVEMENT_CONFIG = {
  moveSpeed: 6,
  halfExtent: PLAYER_BOX_CONFIG.width / 2,
} as const;

export const WORLD_GRID_CONFIG = {
  unitMeters: 1,
  cellSize: 1,
  rotationStepRad: Math.PI / 2,
  maxBuildBatchSize: 64,
} as const;

export const PALISADE_MESSAGES = {
  PLAYER_INPUT: 'player_input',
  PLACE_STRUCTURES: 'place_structures',
  REMOVE_STRUCTURE: 'remove_structure',
} as const;

/**
 * Distinct medieval heraldic palette used for player boxes
 * in both multiplayer games and the Developer Studio Playground.
 */
export const PLAYER_BOX_COLORS = [
  '#2F855A', // Forest Emerald
  '#D69E2E', // Banner Gold
  '#C53030', // Crimson Keep
  '#2B6CB0', // Royal Cobalt
  '#C05621', // Forged Amber
  '#6B46C1', // Cloak Violet
  '#319795', // River Teal
  '#B83280', // Herald Rose
] as const;

export const DEFAULT_GAME_NAME = 'Palisade Outpost';
export const DEFAULT_PLAYER_NAME = 'Settler';
export const MAX_DISPLAY_NAME_LENGTH = 24;
export const MAX_GAME_NAME_LENGTH = 40;
