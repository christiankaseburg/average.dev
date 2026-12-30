import type { GridCellRange } from '../building';
import {
  createOrientedWorldBox,
  type CircleCollider2D,
  type WorldBox,
} from '../collision';
import { PLAYER_BOX_CONFIG } from '../player/constants';
import { WORLD_GRID_CONFIG, type Vec3 } from '../world';
import { getMapObjectDefinition } from './objectCatalog';
import { createInitialResourceSnapshots } from './registry';
import type {
  MapDefinition,
  MapObjectDefinition,
  MapVoidFallSpec,
  ResourceNodeSnapshot,
} from './types';

export interface MapCollisionData {
  readonly mapSize: number;
  readonly movementBoxes: WorldBox[];
  readonly movementCircles: CircleCollider2D[];
  readonly projectileBoxes: WorldBox[];
  readonly buildBlockerRanges: GridCellRange[];
  readonly voidFall?: MapVoidFallSpec;
}

const PROJECTILE_CIRCLE_INSCRIBE = 0.85;
const SKIRT_COLLIDER_MARGIN_METERS = 2.0;
const GRID_RANGE_EPS = 1e-3;

function toGridCellRangeFromCircle(x: number, z: number, radius: number): GridCellRange {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  return {
    minX: Math.floor((x - radius) / cellSize),
    maxX: Math.ceil((x + radius) / cellSize),
    minZ: Math.floor((z - radius) / cellSize),
    maxZ: Math.ceil((z + radius) / cellSize),
  };
}

function toGridCellRangeFromBox(box: WorldBox): GridCellRange {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  return {
    minX: Math.floor((box.minX + GRID_RANGE_EPS) / cellSize),
    maxX: Math.ceil((box.maxX - GRID_RANGE_EPS) / cellSize),
    minZ: Math.floor((box.minZ + GRID_RANGE_EPS) / cellSize),
    maxZ: Math.ceil((box.maxZ - GRID_RANGE_EPS) / cellSize),
  };
}

function appendObjectCollider(
  out: MapCollisionData,
  id: string,
  def: MapObjectDefinition,
  x: number,
  z: number,
  rotationY: number,
  scale: number
): void {
  const { collider } = def;
  if (collider.shape === 'none') {
    return;
  }

  if (collider.shape === 'box') {
    const halfW = (collider.width * scale) / 2;
    const halfD = (collider.depth * scale) / 2;
    const maxY = Math.max(0.1, collider.height * scale);
    const box = createOrientedWorldBox(x, z, halfW, halfD, 0, maxY, rotationY);
    if (def.blocksMovement) {
      out.movementBoxes.push(box);
    }
    if (def.blocksProjectiles) {
      out.projectileBoxes.push(box);
    }
    if (def.blocksBuilding) {
      out.buildBlockerRanges.push(toGridCellRangeFromBox(box));
    }
    return;
  }

  const scaledRadius = collider.radius * scale;
  const scaledHeight = Math.max(0.1, collider.height * scale);
  if (def.blocksMovement) {
    out.movementCircles.push({ id, x, z, radius: scaledRadius });
  }
  if (def.blocksProjectiles) {
    const half = scaledRadius * PROJECTILE_CIRCLE_INSCRIBE;
    out.projectileBoxes.push({
      minX: x - half,
      maxX: x + half,
      minY: 0,
      maxY: scaledHeight,
      minZ: z - half,
      maxZ: z + half,
    });
  }
  if (def.blocksBuilding) {
    const buildRadius = (def.buildRadiusMeters ?? collider.radius) * scale;
    out.buildBlockerRanges.push(toGridCellRangeFromCircle(x, z, buildRadius));
  }
}

/**
 * Derives shared movement, projectile/melee LOS, and build-blocking colliders
 * from a MapDefinition and its current live resource node snapshots.
 */
export function buildMapColliders(
  map: MapDefinition,
  activeResources?: readonly ResourceNodeSnapshot[]
): MapCollisionData {
  const out: MapCollisionData = {
    mapSize: map.playableSize,
    movementBoxes: [],
    movementCircles: [],
    projectileBoxes: [],
    buildBlockerRanges: [],
    ...(map.voidFall ? { voidFall: map.voidFall } : {}),
  };

  const cullBound = map.playableSize / 2 + SKIRT_COLLIDER_MARGIN_METERS;
  for (const prop of map.props) {
    if (Math.abs(prop.x) > cullBound || Math.abs(prop.z) > cullBound) {
      continue;
    }
    const def = getMapObjectDefinition(prop.objectId);
    if (!def) {
      continue;
    }
    appendObjectCollider(out, prop.id, def, prop.x, prop.z, prop.rotationY, prop.scale);
  }

  const resources = activeResources ?? createInitialResourceSnapshots(map);
  for (const res of resources) {
    const baseDef = getMapObjectDefinition(res.objectId);
    if (!baseDef) {
      continue;
    }
    const effectiveDef =
      res.remaining <= 0 && baseDef.depletedObjectId
        ? (getMapObjectDefinition(baseDef.depletedObjectId) ?? baseDef)
        : baseDef;
    appendObjectCollider(out, res.id, effectiveDef, res.x, res.z, res.rotationY, res.scale);
  }

  const cellSize = WORLD_GRID_CONFIG.cellSize;
  for (const zone of map.noBuildZones) {
    out.buildBlockerRanges.push({
      minX: Math.floor(zone.minX / cellSize),
      maxX: Math.ceil(zone.maxX / cellSize),
      minZ: Math.floor(zone.minZ / cellSize),
      maxZ: Math.ceil(zone.maxZ / cellSize),
    });
  }

  return out;
}

/**
 * Computes a deterministic player spawn position centered around the map's playerSpawnCenter.
 * Pass `minSpawnRadiusMeters` when a center Keep structure occupies `(cx, cz)` so players
 * spawn cleanly outside the Keep doorway.
 */
export function computeMapPlayerSpawnPosition(
  map: MapDefinition,
  joinOrder: number,
  minSpawnRadiusMeters = 0
): Vec3 {
  const normalizedOrder = Math.max(0, Math.floor(joinOrder));
  const halfBound = Math.max(0, map.playableSize / 2 - PLAYER_BOX_CONFIG.width);
  const clamp = (v: number) => Math.max(-halfBound, Math.min(halfBound, v));
  const round = (v: number) => Math.round(v * 100) / 100;

  const { x: cx, z: cz } = map.playerSpawnCenter;
  if (normalizedOrder === 0) {
    if (minSpawnRadiusMeters > 0) {
      return {
        x: round(clamp(cx)),
        y: PLAYER_BOX_CONFIG.yOffset,
        z: round(clamp(cz + minSpawnRadiusMeters)),
      };
    }
    return { x: round(clamp(cx)), y: PLAYER_BOX_CONFIG.yOffset, z: round(clamp(cz)) };
  }

  const ringCapacity = Math.max(1, map.maxPlayers - 1);
  const ringIndex = Math.floor((normalizedOrder - 1) / ringCapacity) + 1;
  const slotInRing = (normalizedOrder - 1) % ringCapacity;
  const angle = (slotInRing / ringCapacity) * Math.PI * 2;
  const baseRadius = Math.max(PLAYER_BOX_CONFIG.spawnRadius * ringIndex, minSpawnRadiusMeters);
  const maxSafeRadius = Math.max(minSpawnRadiusMeters, map.playerSpawnCenter.safeRadius - 1.5);
  const radius = Math.min(baseRadius, maxSafeRadius);

  return {
    x: round(clamp(cx + Math.cos(angle) * radius)),
    y: PLAYER_BOX_CONFIG.yOffset,
    z: round(clamp(cz + Math.sin(angle) * radius)),
  };
}
