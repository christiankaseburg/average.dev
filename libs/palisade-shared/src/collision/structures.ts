import {
  computeAllWallConnectionProfiles,
  getStructureDefinition,
  isAutoTilingWallDefinition,
  resolveEffectiveEdgeInset,
  snapRotation90,
  type StructureDefinition,
  type StructureDefinitionResolver,
  type StructureSnapshot,
  type WallConnectionProfile,
} from '../building';
import { WORLD_GRID_CONFIG } from '../world';
import type { WorldBox } from './types';

const QUARTER_TURN = Math.PI / 2;

/**
 * Rotates a local XZ rectangle around a world center by exact 90° quarter-turns
 * matching Three.js right-handed `+Y` rotation (`wx = lx cos θ + lz sin θ`, `wz = -lx sin θ + lz cos θ`).
 */
export function rotateLocalXzRectToWorldBox(
  centerX: number,
  centerZ: number,
  localMinX: number,
  localMaxX: number,
  minY: number,
  maxY: number,
  localMinZ: number,
  localMaxZ: number,
  rotationY: number
): WorldBox {
  const snapped = snapRotation90(rotationY);
  const quarterTurns = ((Math.round(snapped / QUARTER_TURN) % 4) + 4) % 4;

  switch (quarterTurns) {
    case 1:
      return {
        minX: centerX + localMinZ,
        maxX: centerX + localMaxZ,
        minY,
        maxY,
        minZ: centerZ - localMaxX,
        maxZ: centerZ - localMinX,
      };
    case 2:
      return {
        minX: centerX - localMaxX,
        maxX: centerX - localMinX,
        minY,
        maxY,
        minZ: centerZ - localMaxZ,
        maxZ: centerZ - localMinZ,
      };
    case 3:
      return {
        minX: centerX - localMaxZ,
        maxX: centerX - localMinZ,
        minY,
        maxY,
        minZ: centerZ + localMinX,
        maxZ: centerZ + localMaxX,
      };
    default:
      return {
        minX: centerX + localMinX,
        maxX: centerX + localMaxX,
        minY,
        maxY,
        minZ: centerZ + localMinZ,
        maxZ: centerZ + localMaxZ,
      };
  }
}

/**
 * Builds an exact oriented WorldBox for an arbitrarily Y-rotated XZ rectangle,
 * storing the enclosing AABB in min/max bounds for SpatialBoxGrid broad-phase queries.
 * When `rotationY` is within 1e-4 rad of a 90° multiple, returns a pure AABB.
 */
export function createOrientedWorldBox(
  centerX: number,
  centerZ: number,
  halfWidth: number,
  halfDepth: number,
  minY: number,
  maxY: number,
  rotationY: number
): WorldBox {
  const nearestQuarter = Math.round(rotationY / QUARTER_TURN) * QUARTER_TURN;
  if (Math.abs(rotationY - nearestQuarter) < 1e-4) {
    return rotateLocalXzRectToWorldBox(
      centerX,
      centerZ,
      -halfWidth,
      halfWidth,
      minY,
      maxY,
      -halfDepth,
      halfDepth,
      nearestQuarter
    );
  }
  const cosY = Math.cos(rotationY);
  const sinY = Math.sin(rotationY);
  const extX = Math.abs(cosY) * halfWidth + Math.abs(sinY) * halfDepth;
  const extZ = Math.abs(sinY) * halfWidth + Math.abs(cosY) * halfDepth;
  return {
    minX: centerX - extX,
    maxX: centerX + extX,
    minY,
    maxY,
    minZ: centerZ - extZ,
    maxZ: centerZ + extZ,
    rotationY,
    centerX,
    centerZ,
    halfWidth,
    halfDepth,
    cosY,
    sinY,
  };
}

function appendWallColliderBoxes(
  out: WorldBox[],
  structure: StructureSnapshot,
  def: StructureDefinition,
  profile: WallConnectionProfile | undefined
): void {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  const halfCell = cellSize / 2;
  const maxY = Math.max(0.1, def.dimensions.height);
  const halfDepth = Math.max(0.08, Math.min(halfCell, def.dimensions.depth / 2));
  const postSize = Math.min(def.dimensions.width * 0.52, def.dimensions.depth + 0.08);
  const postCapSize = Math.min(def.dimensions.width * 0.58, postSize + 0.06);
  const postHalf = postCapSize / 2;
  const rot = profile ? profile.visualRotationY : snapRotation90(structure.rotationY);
  const insets = profile?.localInsets ?? { north: 0, east: 0, south: 0, west: 0 };

  const pushLocal = (lMinX: number, lMaxX: number, lMinZ: number, lMaxZ: number): void => {
    out.push({
      ...rotateLocalXzRectToWorldBox(
        structure.x,
        structure.z,
        lMinX,
        lMaxX,
        0,
        maxY,
        lMinZ,
        lMaxZ,
        rot
      ),
      ownerId: structure.id,
    });
  };

  const shape = profile?.shape ?? 'isolated';
  if (shape === 'isolated') {
    pushLocal(-halfCell, halfCell, -halfDepth, halfDepth);
    return;
  }

  if (shape === 'straight') {
    pushLocal(-halfCell - insets.west, halfCell + insets.east, -halfDepth, halfDepth);
    return;
  }

  if (shape === 'end') {
    pushLocal(-halfCell, -halfCell + postCapSize, -postHalf, postHalf);
    pushLocal(-halfCell + postHalf, halfCell + insets.east, -halfDepth, halfDepth);
    return;
  }

  // corner, tee, and cross all share the center post + east/south arms
  pushLocal(-postHalf, postHalf, -postHalf, postHalf);
  pushLocal(0, halfCell + insets.east, -halfDepth, halfDepth);
  pushLocal(-halfDepth, halfDepth, 0, halfCell + insets.south);

  if (shape === 'tee' || shape === 'cross') {
    pushLocal(-halfCell - insets.west, 0, -halfDepth, halfDepth);
  }
  if (shape === 'cross') {
    pushLocal(-halfDepth, halfDepth, -halfCell - insets.north, 0);
  }
}

/**
 * Derives tight, shape-aware world-space collision boxes for placed structures.
 * Shared identically by projectiles, melee line-of-sight, and player/actor movement.
 */
export function buildStructureColliders(
  structures: readonly StructureSnapshot[],
  resolveDefinition: StructureDefinitionResolver = getStructureDefinition
): WorldBox[] {
  if (structures.length === 0) {
    return [];
  }

  const cellSize = WORLD_GRID_CONFIG.cellSize;
  const profiles = computeAllWallConnectionProfiles(structures, resolveDefinition);
  const boxes: WorldBox[] = [];

  for (const structure of structures) {
    const def = resolveDefinition(structure.structureId);
    if (!def) {
      continue;
    }

    if (isAutoTilingWallDefinition(def)) {
      appendWallColliderBoxes(boxes, structure, def, profiles.get(structure.id));
      continue;
    }

    const maxY = Math.max(0.1, def.dimensions.height);
    const inset = resolveEffectiveEdgeInset(def);
    const cellW = def.gridFootprint.widthCells * cellSize;
    const cellD = def.gridFootprint.depthCells * cellSize;
    const halfW = Math.max(0.1, Math.min(def.dimensions.width, cellW - 2 * inset)) / 2;
    const halfD = Math.max(0.1, Math.min(def.dimensions.depth, cellD - 2 * inset)) / 2;
    const rot = snapRotation90(structure.rotationY);

    // Open interactive gates emit only thin outer post colliders so players, NPCs, and projectiles pass through.
    const isOpenGate =
      Boolean(def.interaction) &&
      structure.interactionState === 'open' &&
      def.interaction?.blocksMovementWhenOpen === false;
    if (isOpenGate) {
      const postW = Math.min(halfW * 0.85, def.interaction?.openPostWidthMeters ?? 0.24);
      boxes.push(
        {
          ...rotateLocalXzRectToWorldBox(
            structure.x,
            structure.z,
            -halfW,
            -halfW + postW,
            0,
            maxY,
            -halfD,
            halfD,
            rot
          ),
          ownerId: structure.id,
        },
        {
          ...rotateLocalXzRectToWorldBox(
            structure.x,
            structure.z,
            halfW - postW,
            halfW,
            0,
            maxY,
            -halfD,
            halfD,
            rot
          ),
          ownerId: structure.id,
        }
      );
      continue;
    }

    boxes.push({
      ...rotateLocalXzRectToWorldBox(
        structure.x,
        structure.z,
        -halfW,
        halfW,
        0,
        maxY,
        -halfD,
        halfD,
        rot
      ),
      ownerId: structure.id,
    });
  }

  return boxes;
}
