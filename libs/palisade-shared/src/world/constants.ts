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

export const WORLD_GRID_CONFIG = {
  unitMeters: 1,
  cellSize: 1,
  rotationStepRad: Math.PI / 2,
  maxBuildBatchSize: 64,
} as const;

export const DEFAULT_GAME_NAME = 'Palisade Outpost';
export const MAX_DISPLAY_NAME_LENGTH = 24;
export const MAX_GAME_NAME_LENGTH = 40;
