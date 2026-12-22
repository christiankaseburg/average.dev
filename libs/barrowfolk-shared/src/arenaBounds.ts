import { ARENA_CONTAINMENT_CONSTANTS, SURVIVAL_MAP_CONSTANTS } from './constants';

export interface ArenaBoundEntity {
  x: number;
  z: number;
  y?: number;
  vy?: number;
}

export interface ConstrainArenaOptions {
  wallInset?: number;
  maxY?: number;
}

export function getArenaWallInset(arenaSize: number): number {
  return arenaSize === SURVIVAL_MAP_CONSTANTS.MAP_SIZE
    ? ARENA_CONTAINMENT_CONSTANTS.SURVIVAL_WALL_INSET
    : 0;
}

export function getArenaHalfBound(
  arenaSize: number,
  entityRadius: number,
  wallInset = 0
): number {
  return Math.max(0, arenaSize / 2 - entityRadius - wallInset);
}

/**
 * Unconditionally clamps an entity inside the 3D arena containment box at every
 * altitude so players and NPCs cannot jump over, vault, or exit the perimeter.
 * Returns true if any coordinate was clamped.
 */
export function constrainEntityToArenaBox(
  pos: ArenaBoundEntity,
  arenaSize: number,
  entityRadius: number,
  options: ConstrainArenaOptions = {}
): boolean {
  const halfBound = getArenaHalfBound(
    arenaSize,
    entityRadius,
    options.wallInset ?? 0
  );
  const maxY = options.maxY ?? ARENA_CONTAINMENT_CONSTANTS.MAX_PLAYER_Y;
  let clamped = false;

  if (pos.x < -halfBound) {
    pos.x = -halfBound;
    clamped = true;
  } else if (pos.x > halfBound) {
    pos.x = halfBound;
    clamped = true;
  }

  if (pos.z < -halfBound) {
    pos.z = -halfBound;
    clamped = true;
  } else if (pos.z > halfBound) {
    pos.z = halfBound;
    clamped = true;
  }

  if (typeof pos.y === 'number') {
    if (pos.y < 0) {
      pos.y = 0;
      if (typeof pos.vy === 'number' && pos.vy < 0) {
        pos.vy = 0;
      }
      clamped = true;
    } else if (pos.y > maxY) {
      pos.y = maxY;
      if (typeof pos.vy === 'number' && pos.vy > 0) {
        pos.vy = 0;
      }
      clamped = true;
    }
  }

  return clamped;
}

export function isPointInsideArenaBox(
  x: number,
  y: number,
  z: number,
  arenaSize: number,
  wallInset = 0
): boolean {
  const half = Math.max(0, arenaSize / 2 - wallInset);
  return (
    Math.abs(x) <= half &&
    Math.abs(z) <= half &&
    y >= 0 &&
    y <= ARENA_CONTAINMENT_CONSTANTS.BOX_HEIGHT
  );
}
