import { createBox, createCylinder, type Collider } from '../../physics/colliders';
import { HOLIDAY_SQUARE } from './holidaySquare';
import type { FeastMapDefinition } from './types';

export * from './types';
export * from './scatter';
export { HOLIDAY_SQUARE } from './holidaySquare';

/** Add new Feast Square maps here (one definition file + one registry line). */
export const FEAST_MAPS: Readonly<Record<string, FeastMapDefinition>> = {
  holiday_square: HOLIDAY_SQUARE,
};

export const DEFAULT_FEAST_MAP_ID = 'holiday_square';

export function getFeastMap(id: string): FeastMapDefinition {
  return FEAST_MAPS[id] ?? FEAST_MAPS[DEFAULT_FEAST_MAP_ID];
}

/**
 * Colliders for a Feast Square map: wide ground slab, 4 tall impenetrable fence walls,
 * and solid cylinder colliders for unconsumable centerpiece obstacles.
 */
export function createFeastColliders(def: FeastMapDefinition): Collider[] {
  const h = def.halfExtent;
  const size = h * 2;
  const wallThickness = 2;
  const wallHeight = 8;
  const wallCenter = h + wallThickness / 2;
  const wallSpan = size + wallThickness * 2;

  const colliders: Collider[] = [
    createBox('ground', 0, -0.5, 0, size + 12, 1, size + 12),
    createBox('fence_north', 0, wallHeight / 2, -wallCenter, wallSpan, wallHeight, wallThickness),
    createBox('fence_south', 0, wallHeight / 2, wallCenter, wallSpan, wallHeight, wallThickness),
    createBox('fence_west', -wallCenter, wallHeight / 2, 0, wallThickness, wallHeight, wallSpan),
    createBox('fence_east', wallCenter, wallHeight / 2, 0, wallThickness, wallHeight, wallSpan),
  ];

  for (const obs of def.obstacles) {
    colliders.push(createCylinder(obs.id, obs.x, obs.z, obs.radius, 0, obs.height));
  }
  return colliders;
}
