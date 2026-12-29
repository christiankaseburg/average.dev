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

export const PLAYER_JUMP_CONFIG = {
  baseY: PLAYER_BOX_CONFIG.yOffset,
  jumpVelocity: 6.4,
  gravity: 18,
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

export const PLAYER_MAX_HP = 100;
export const PLAYER_HIT_RADIUS = 0.48;
export const PLAYER_HIT_HEIGHT = 1.7;
export const PLAYER_COLLISION_RADIUS = 0.38;
export const NPC_COLLISION_RADIUS = 0.42;

export const DEFAULT_PLAYER_NAME = 'Settler';

/**
 * Assigns a stable color from the shared heraldic palette.
 */
export function assignPlayerColor(joinOrder: number): string {
  const normalizedOrder = Math.max(0, Math.floor(joinOrder));
  const index = normalizedOrder % PLAYER_BOX_COLORS.length;
  return PLAYER_BOX_COLORS[index];
}
