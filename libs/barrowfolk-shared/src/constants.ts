export const ROOM_NAMES = {
  BATTLE_ROYALE: 'battle_royale',
} as const;

export const GAME_CONSTANTS = {
  MAX_PLAYERS_DEFAULT: 16,
  MIN_PLAYERS_TO_START: 2,
  DEFAULT_MAX_HEALTH: 100,
  ARENA_SIZE: 60,
  TICK_RATE_HZ: 30,
} as const;

export const MOVEMENT_CONSTANTS = {
  MOVE_SPEED: 8,
  JUMP_VELOCITY: 9,
  GRAVITY: 24,
  PLAYER_HALF_EXTENT: 0.5,
} as const;

export const MESSAGE_TYPES = {
  CHAT: 'chat',
  START_MATCH: 'start_match',
  PLAYER_INPUT: 'player_input',
  EQUIP_LOADOUT: 'equip_loadout',
  ATTACK: 'attack',
} as const;
