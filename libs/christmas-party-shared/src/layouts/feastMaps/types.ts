import type { FeastItemKind } from '../../types';

export interface FeastSpawn {
  x: number;
  y: number;
  z: number;
  faceY: number;
}

export interface FeastItemPlacement {
  id: string;
  kind: FeastItemKind;
  x: number;
  z: number;
  rotY?: number;
}

/** Static, unconsumable landmark/obstacle (e.g. the giant centerpiece Christmas tree). */
export interface FeastObstacle {
  id: string;
  assetKey: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  scale: number;
  rotY?: number;
}

/** Declarative rule for organically scattering one item kind across the square. */
export interface FeastSpawnRule {
  kind: FeastItemKind;
  count: number;
  minCenterDist: number;
  maxCenterDist?: number;
}

/**
 * Pure-data definition for a Feast Square map.
 * Add a new map by creating one definition file + one line in `FEAST_MAPS`.
 */
export interface FeastMapDefinition {
  id: string;
  name: string;
  theme: 'holiday_square';
  /** Playable square extends from -halfExtent to +halfExtent in X and Z. */
  halfExtent: number;
  /** Length of each visual candy fence segment lining the perimeter (m). */
  fenceSegmentLength: number;
  /** Match duration cap in seconds. */
  matchDurationSeconds: number;
  spawns: readonly FeastSpawn[];
  obstacles: readonly FeastObstacle[];
  spawnRules: readonly FeastSpawnRule[];
  /** Optional pinned items for maps that want specific fixed landmarks. */
  fixedItems?: readonly FeastItemPlacement[];
}
