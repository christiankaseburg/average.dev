import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_PLAYERS,
  PLAYER_BOX_COLORS,
  PLAYER_BOX_CONFIG,
  UV_MAP_CONFIG,
} from './constants';
import type { Vec3 } from './types';

function clampToMap(value: number): number {
  const halfBound = Math.max(0, UV_MAP_CONFIG.size / 2 - PLAYER_BOX_CONFIG.width);
  return Math.max(-halfBound, Math.min(halfBound, value));
}

function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes a deterministic, non-overlapping spawn position on the UV editor map.
 * Player 0 spawns at center; subsequent players fan out evenly on concentric rings.
 */
export function computePlayerSpawnPosition(joinOrder: number): Vec3 {
  const normalizedOrder = Math.max(0, Math.floor(joinOrder));
  if (normalizedOrder === 0) {
    return { x: 0, y: PLAYER_BOX_CONFIG.yOffset, z: 0 };
  }

  const ringCapacity = Math.max(1, MAX_PLAYERS - 1);
  const ringIndex = Math.floor((normalizedOrder - 1) / ringCapacity) + 1;
  const slotInRing = (normalizedOrder - 1) % ringCapacity;
  const angle = (slotInRing / ringCapacity) * Math.PI * 2;
  const radius = PLAYER_BOX_CONFIG.spawnRadius * ringIndex;

  return {
    x: roundCoordinate(clampToMap(Math.cos(angle) * radius)),
    y: PLAYER_BOX_CONFIG.yOffset,
    z: roundCoordinate(clampToMap(Math.sin(angle) * radius)),
  };
}

/**
 * Assigns a stable box color from the shared heraldic palette.
 */
export function assignPlayerColor(joinOrder: number): string {
  const normalizedOrder = Math.max(0, Math.floor(joinOrder));
  const index = normalizedOrder % PLAYER_BOX_COLORS.length;
  return PLAYER_BOX_COLORS[index];
}

/**
 * Trims, collapses whitespace, and caps user-provided names.
 */
export function sanitizeDisplayName(
  raw: unknown,
  fallback: string,
  maxLength: number = MAX_DISPLAY_NAME_LENGTH
): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return fallback;
  }
  return cleaned.slice(0, maxLength);
}
