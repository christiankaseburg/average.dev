import { WORLD_GRID_CONFIG } from '../world';
import {
  computeOccupiedCellRange,
  snapRotation90,
  type StructureDefinitionResolver,
  type StructureFootprintRef,
} from './building';
import { getStructureDefinition } from './structureSpec';
import type { StructureDefinition, StructureSnapshot } from './types';

const QUARTER_TURN = Math.PI / 2;

export const WALL_CONNECTION_MASK = {
  NONE: 0,
  NORTH: 1, // -Z
  EAST: 2, // +X
  SOUTH: 4, // +Z
  WEST: 8, // -X
} as const;

export interface CardinalSideInsets {
  north: number;
  east: number;
  south: number;
  west: number;
}

export type WallShapeKind = 'isolated' | 'end' | 'straight' | 'corner' | 'tee' | 'cross';

export interface WallConnectionProfile {
  /** Bitmask using `WALL_CONNECTION_MASK` in world coordinates (before local rotation). */
  worldMask: number;
  /** Canonical visual shape variant. */
  shape: WallShapeKind;
  /** World-space Y rotation (radians) to orient the canonical shape, or fallback rotation when isolated. */
  visualRotationY: number;
  /** Extra reach (meters) past the ±0.5m cell edge in world axes to bridge inset neighbors. */
  worldInsets: CardinalSideInsets;
  /** Extra reach (meters) rotated into the canonical shape's local coordinate frame. */
  localInsets: CardinalSideInsets;
}

export interface WallConnectionOptions {
  /** When false, walls connect only to other walls and do not auto-bridge non-wall structures. Defaults to true. */
  autoBridgeStructures?: boolean;
}

export interface OccupiedCellEntry {
  ref: StructureFootprintRef;
  def: StructureDefinition;
}

export type OccupiedCellMap = ReadonlyMap<number, OccupiedCellEntry>;

interface ShapeRotationEntry {
  shape: WallShapeKind;
  rotationY: number;
}

const SHAPE_ROTATION_TABLE: Readonly<Record<number, ShapeRotationEntry>> = {
  [WALL_CONNECTION_MASK.EAST]: { shape: 'end', rotationY: 0 },
  [WALL_CONNECTION_MASK.NORTH]: { shape: 'end', rotationY: QUARTER_TURN },
  [WALL_CONNECTION_MASK.WEST]: { shape: 'end', rotationY: Math.PI },
  [WALL_CONNECTION_MASK.SOUTH]: { shape: 'end', rotationY: -QUARTER_TURN },
  [WALL_CONNECTION_MASK.EAST | WALL_CONNECTION_MASK.WEST]: {
    shape: 'straight',
    rotationY: 0,
  },
  [WALL_CONNECTION_MASK.NORTH | WALL_CONNECTION_MASK.SOUTH]: {
    shape: 'straight',
    rotationY: QUARTER_TURN,
  },
  [WALL_CONNECTION_MASK.EAST | WALL_CONNECTION_MASK.SOUTH]: {
    shape: 'corner',
    rotationY: 0,
  },
  [WALL_CONNECTION_MASK.NORTH | WALL_CONNECTION_MASK.EAST]: {
    shape: 'corner',
    rotationY: QUARTER_TURN,
  },
  [WALL_CONNECTION_MASK.WEST | WALL_CONNECTION_MASK.NORTH]: {
    shape: 'corner',
    rotationY: Math.PI,
  },
  [WALL_CONNECTION_MASK.SOUTH | WALL_CONNECTION_MASK.WEST]: {
    shape: 'corner',
    rotationY: -QUARTER_TURN,
  },
  [WALL_CONNECTION_MASK.EAST | WALL_CONNECTION_MASK.SOUTH | WALL_CONNECTION_MASK.WEST]: {
    shape: 'tee',
    rotationY: 0,
  },
  [WALL_CONNECTION_MASK.NORTH | WALL_CONNECTION_MASK.EAST | WALL_CONNECTION_MASK.SOUTH]: {
    shape: 'tee',
    rotationY: QUARTER_TURN,
  },
  [WALL_CONNECTION_MASK.WEST | WALL_CONNECTION_MASK.NORTH | WALL_CONNECTION_MASK.EAST]: {
    shape: 'tee',
    rotationY: Math.PI,
  },
  [WALL_CONNECTION_MASK.SOUTH | WALL_CONNECTION_MASK.WEST | WALL_CONNECTION_MASK.NORTH]: {
    shape: 'tee',
    rotationY: -QUARTER_TURN,
  },
  [WALL_CONNECTION_MASK.NORTH |
    WALL_CONNECTION_MASK.EAST |
    WALL_CONNECTION_MASK.SOUTH |
    WALL_CONNECTION_MASK.WEST]: {
    shape: 'cross',
    rotationY: 0,
  },
};

const ZERO_INSETS: Readonly<CardinalSideInsets> = {
  north: 0,
  east: 0,
  south: 0,
  west: 0,
};

interface CardinalNeighborStep {
  side: keyof CardinalSideInsets;
  bit: number;
  dirX: number;
  dirZ: number;
}

const CARDINAL_NEIGHBORS: readonly CardinalNeighborStep[] = [
  { side: 'north', bit: WALL_CONNECTION_MASK.NORTH, dirX: 0, dirZ: -1 },
  { side: 'east', bit: WALL_CONNECTION_MASK.EAST, dirX: 1, dirZ: 0 },
  { side: 'south', bit: WALL_CONNECTION_MASK.SOUTH, dirX: 0, dirZ: 1 },
  { side: 'west', bit: WALL_CONNECTION_MASK.WEST, dirX: -1, dirZ: 0 },
];

const CELL_KEY_BIAS = 32768;

export function toCellKey(cellX: number, cellZ: number): number {
  return ((cellX + CELL_KEY_BIAS) << 16) | ((cellZ + CELL_KEY_BIAS) & 0xffff);
}

export function getStructureCellCoord(
  x: number,
  z: number
): { cellX: number; cellZ: number } {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  return {
    cellX: Math.floor(x / cellSize),
    cellZ: Math.floor(z / cellSize),
  };
}

/**
 * Returns true if the definition represents an auto-tiling wall segment.
 */
export function isAutoTilingWallDefinition(
  def: StructureDefinition | undefined
): boolean {
  return Boolean(def?.wallConnection?.actsAsWall && def.wallConnection.enabled !== false);
}

/**
 * Computes the procedural inset (meters) an adjacent wall arm should bridge to meet `def` flush.
 * Returns `0` for walls, disabled configs, `mode: 'model'` (default when `assetKey` is set),
 * or when `options.autoBridgeStructures` is explicitly `false`.
 */
export function resolveEffectiveEdgeInset(
  def: StructureDefinition,
  options?: WallConnectionOptions
): number {
  const config = def.wallConnection;
  if (!config || config.enabled === false || config.actsAsWall) {
    return 0;
  }
  if (options?.autoBridgeStructures === false) {
    return 0;
  }
  const mode = config.mode ?? (def.assetKey ? 'model' : 'auto');
  return mode === 'auto' ? Math.max(0, config.edgeInsetMeters) : 0;
}

/**
 * Returns true if a neighbor structure accepts a wall connecting toward `(dirX, dirZ)`.
 */
export function doesStructureAcceptWallFromDirection(
  def: StructureDefinition,
  rotationY: number,
  dirX: number,
  dirZ: number,
  options?: WallConnectionOptions
): boolean {
  const config = def.wallConnection;
  if (!config || config.enabled === false) {
    return false;
  }
  if (!config.actsAsWall && options?.autoBridgeStructures === false) {
    return false;
  }
  if (config.sides === 'all') {
    return true;
  }
  const snapped = snapRotation90(rotationY);
  if (config.sides === 'non_front') {
    const frontX = Math.round(Math.sin(snapped));
    const frontZ = Math.round(Math.cos(snapped));
    // dirX/dirZ points from the wall into the structure; skip approaching its front (+Z) face.
    return !(dirX === -frontX && dirZ === -frontZ);
  }
  const quarterTurns = Math.round(Math.abs(snapped) / QUARTER_TURN);
  if (quarterTurns % 2 === 1) {
    return dirZ !== 0 && dirX === 0;
  }
  return dirX !== 0 && dirZ === 0;
}

/**
 * Indexes all occupied integer grid cells to their structure footprint ref and definition.
 */
export function buildOccupiedCellMap(
  structures: readonly StructureFootprintRef[],
  resolveDefinition: StructureDefinitionResolver = getStructureDefinition
): OccupiedCellMap {
  const cellMap = new Map<number, OccupiedCellEntry>();

  for (const ref of structures) {
    const def = resolveDefinition(ref.structureId);
    if (!def) {
      continue;
    }
    const range = computeOccupiedCellRange(def, ref.x, ref.z, ref.rotationY);
    for (let cx = range.minX; cx < range.maxX; cx += 1) {
      for (let cz = range.minZ; cz < range.maxZ; cz += 1) {
        cellMap.set(toCellKey(cx, cz), { ref, def });
      }
    }
  }

  return cellMap;
}

/**
 * Transforms world-space cardinal insets into a canonical shape's local coordinate frame
 * under Three.js right-handed `+Y` rotation (`wx = lx cos θ + lz sin θ`, `wz = -lx sin θ + lz cos θ`).
 */
export function rotateWorldInsetsToLocal(
  world: CardinalSideInsets,
  rotationY: number
): CardinalSideInsets {
  const snapped = snapRotation90(rotationY);
  const quarterTurns = ((Math.round(snapped / QUARTER_TURN) % 4) + 4) % 4;

  switch (quarterTurns) {
    case 1:
      return {
        north: world.west,
        east: world.north,
        south: world.east,
        west: world.south,
      };
    case 2:
      return {
        north: world.south,
        east: world.west,
        south: world.north,
        west: world.east,
      };
    case 3:
      return {
        north: world.east,
        east: world.south,
        south: world.west,
        west: world.north,
      };
    default:
      return {
        north: world.north,
        east: world.east,
        south: world.south,
        west: world.west,
      };
  }
}

/**
 * Maps a 4-bit cardinal connection bitmask onto a canonical wall shape and Three.js `+Y` rotation.
 */
export function resolveShapeAndRotation(
  worldMask: number,
  fallbackRotationY: number
): { shape: WallShapeKind; visualRotationY: number } {
  const entry = SHAPE_ROTATION_TABLE[worldMask];
  if (!entry) {
    return {
      shape: 'isolated',
      visualRotationY: snapRotation90(fallbackRotationY),
    };
  }
  return {
    shape: entry.shape,
    visualRotationY: entry.rotationY,
  };
}

/**
 * Computes the auto-tiled connection profile for a single wall segment against `cellMap`.
 */
export function computeWallConnectionProfile(
  wall: StructureFootprintRef,
  cellMap: OccupiedCellMap,
  options?: WallConnectionOptions
): WallConnectionProfile {
  const { cellX, cellZ } = getStructureCellCoord(wall.x, wall.z);
  const worldInsets: CardinalSideInsets = { ...ZERO_INSETS };
  let worldMask = WALL_CONNECTION_MASK.NONE;

  for (const step of CARDINAL_NEIGHBORS) {
    const neighbor = cellMap.get(toCellKey(cellX + step.dirX, cellZ + step.dirZ));
    if (!neighbor) {
      continue;
    }
    if (
      !doesStructureAcceptWallFromDirection(
        neighbor.def,
        neighbor.ref.rotationY,
        step.dirX,
        step.dirZ,
        options
      )
    ) {
      continue;
    }
    worldMask |= step.bit;
    worldInsets[step.side] = resolveEffectiveEdgeInset(neighbor.def, options);
  }

  const { shape, visualRotationY } = resolveShapeAndRotation(worldMask, wall.rotationY);
  const localInsets = rotateWorldInsetsToLocal(worldInsets, visualRotationY);

  return {
    worldMask,
    shape,
    visualRotationY,
    worldInsets,
    localInsets,
  };
}

/**
 * Computes auto-tiled connection profiles keyed by `structure.id` for all wall entities.
 */
export function computeAllWallConnectionProfiles(
  structures: readonly StructureSnapshot[],
  resolveDefinition: StructureDefinitionResolver = getStructureDefinition,
  options?: WallConnectionOptions
): Map<string, WallConnectionProfile> {
  const profiles = new Map<string, WallConnectionProfile>();
  const cellMap = buildOccupiedCellMap(structures, resolveDefinition);

  for (const structure of structures) {
    const def = resolveDefinition(structure.structureId);
    if (!isAutoTilingWallDefinition(def)) {
      continue;
    }
    profiles.set(structure.id, computeWallConnectionProfile(structure, cellMap, options));
  }

  return profiles;
}

/**
 * Formats a deterministic mesh/preview cache key from a structure ID and connection profile.
 */
export function formatWallVariantKey(
  structureId: string,
  profile: WallConnectionProfile
): string {
  const n = Math.round(profile.localInsets.north * 1000);
  const e = Math.round(profile.localInsets.east * 1000);
  const s = Math.round(profile.localInsets.south * 1000);
  const w = Math.round(profile.localInsets.west * 1000);
  return `${structureId}:${profile.shape}:${n},${e},${s},${w}`;
}
