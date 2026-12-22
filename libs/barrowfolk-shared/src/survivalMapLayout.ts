import type { ObstacleCircle } from './buildableCollision';
import { getBuildableDefinition } from './buildableRegistry';
import { getWorldConnectors } from './buildableSnap';
import { SURVIVAL_MAP_CONSTANTS } from './constants';
import type {
  PlacedStructureSnapshot,
  ResourceNodeSnapshot,
  ResourceType,
} from './types';

export type MapTileId =
  | 'tile_limestone_plaza'
  | 'tile_cobble_path'
  | 'tile_resource_ground'
  | 'tile_meadow_grass';

export type MapPropId =
  | 'border_cliff'
  | 'border_cliff_corner'
  | 'ruin_pillar'
  | 'olive_shrub';

export interface SurvivalTilePlacement {
  x: number;
  z: number;
  tileId: MapTileId;
  rotationY: number;
}

export interface SurvivalPropPlacement {
  id: string;
  propId: MapPropId;
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  colliderRadius?: number;
  height?: number;
  blocksMovement?: boolean;
  blocksProjectiles?: boolean;
}

export interface SurvivalResourceSpot {
  id: string;
  resourceType: ResourceType;
  label: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface SurvivalMapDefinition {
  id: string;
  arenaSize: number;
  tileSize: number;
  safeSpawnRadius: number;
  tiles: readonly SurvivalTilePlacement[];
  props: readonly SurvivalPropPlacement[];
  resourceSpots: readonly SurvivalResourceSpot[];
}

export interface WallJunctionPoint {
  x: number;
  z: number;
  height: number;
  buildableId: string;
}

const QUARTER_TURN = Math.PI / 2;

const QUADRANT_RESOURCE_TEMPLATES: ReadonlyArray<{
  x: number;
  z: number;
  resourceType: ResourceType;
  baseYaw: number;
}> = [
  { x: 13, z: 7, resourceType: 'wood', baseYaw: 0.25 },
  { x: 7, z: 15, resourceType: 'stone', baseYaw: 1.05 },
  { x: 19, z: 13, resourceType: 'stone', baseYaw: 2.1 },
  { x: 13, z: 21, resourceType: 'wood', baseYaw: 0.8 },
  { x: 27, z: 11, resourceType: 'wood', baseYaw: 1.6 },
  { x: 21, z: 25, resourceType: 'stone', baseYaw: 2.75 },
];

const QUADRANT_SIGNS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

const QUADRANT_SHRUB_TEMPLATES: ReadonlyArray<readonly [number, number, number]> = [
  [11, 13, 0.95],
  [23, 7, 1.05],
  [9, 27, 0.9],
  [31, 19, 1.15],
];

function buildResourceSpots(): SurvivalResourceSpot[] {
  const spots: SurvivalResourceSpot[] = [];
  let seq = 1;

  for (let q = 0; q < QUADRANT_SIGNS.length; q += 1) {
    const [sx, sz] = QUADRANT_SIGNS[q];
    for (const tpl of QUADRANT_RESOURCE_TEMPLATES) {
      const resourceType = tpl.resourceType;
      spots.push({
        id: `res-${seq}`,
        resourceType,
        label: resourceType === 'wood' ? 'Timber Tree' : 'Stone Boulder',
        x: tpl.x * sx,
        z: tpl.z * sz,
        rotationY: Number((tpl.baseYaw + q * QUARTER_TURN).toFixed(3)),
      });
      seq += 1;
    }
  }

  return spots;
}

function buildTiles(resourceSpots: readonly SurvivalResourceSpot[]): SurvivalTilePlacement[] {
  const tileByKey = new Map<string, SurvivalTilePlacement>();
  const setTile = (x: number, z: number, tileId: MapTileId, rotationY = 0): void => {
    const key = `${x},${z}`;
    if (!tileByKey.has(key)) {
      tileByKey.set(key, { x, z, tileId, rotationY });
    }
  };

  // Central 12m x 12m (6 x 6 tiles) limestone citadel plaza.
  const plazaCoords = [-5, -3, -1, 1, 3, 5];
  for (const x of plazaCoords) {
    for (const z of plazaCoords) {
      const rot = (((x + z) / 2) & 1) * QUARTER_TURN;
      setTile(x, z, 'tile_limestone_plaza', rot);
    }
  }

  // Four cardinal cobble roads (4m wide: 2 adjacent 2.0m tile lanes per side).
  const roadDistances: number[] = [];
  for (let d = 7; d <= 35; d += 2) {
    roadDistances.push(d);
  }
  for (const dist of roadDistances) {
    for (const lane of [-1, 1]) {
      setTile(lane, dist, 'tile_cobble_path', QUARTER_TURN);
      setTile(lane, -dist, 'tile_cobble_path', QUARTER_TURN);
      setTile(dist, lane, 'tile_cobble_path', 0);
      setTile(-dist, lane, 'tile_cobble_path', 0);
    }
  }

  // Organic clearing pads beneath each resource spot.
  const padOffsets: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ];
  for (const spot of resourceSpots) {
    for (const [ox, oz] of padOffsets) {
      const tx = spot.x + ox;
      const tz = spot.z + oz;
      if (Math.abs(tx) > 39 || Math.abs(tz) > 39) continue;
      setTile(tx, tz, 'tile_resource_ground', 0);
    }
  }

  // Fill all remaining cells of the 40 x 40 grid with meadow grass tiles.
  for (let x = -39; x <= 39; x += 2) {
    for (let z = -39; z <= 39; z += 2) {
      const rot = ((Math.abs(x * 3 + z * 5) >> 1) & 3) * QUARTER_TURN;
      setTile(x, z, 'tile_meadow_grass', rot);
    }
  }

  return Array.from(tileByKey.values());
}

function buildProps(): SurvivalPropPlacement[] {
  const props: SurvivalPropPlacement[] = [];
  const half = SURVIVAL_MAP_CONSTANTS.MAP_SIZE / 2;
  const cliffOffset = half + 0.75;

  // Perimeter border cliffs (4.0m wide segments, 20 per edge).
  let cliffSeq = 1;
  for (let pos = -38; pos <= 38; pos += 4) {
    props.push({
      id: `cliff-n-${cliffSeq}`,
      propId: 'border_cliff',
      x: pos,
      z: -cliffOffset,
      rotationY: 0,
      scale: 1,
    });
    props.push({
      id: `cliff-s-${cliffSeq}`,
      propId: 'border_cliff',
      x: pos,
      z: cliffOffset,
      rotationY: Math.PI,
      scale: 1,
    });
    props.push({
      id: `cliff-w-${cliffSeq}`,
      propId: 'border_cliff',
      x: -cliffOffset,
      z: pos,
      rotationY: QUARTER_TURN,
      scale: 1,
    });
    props.push({
      id: `cliff-e-${cliffSeq}`,
      propId: 'border_cliff',
      x: cliffOffset,
      z: pos,
      rotationY: -QUARTER_TURN,
      scale: 1,
    });
    cliffSeq += 1;
  }

  // Four seamless mitered corner cliffs sealing the NW, NE, SE, and SW perimeter joints.
  props.push(
    {
      id: 'cliff-corner-nw',
      propId: 'border_cliff_corner',
      x: -cliffOffset,
      z: -cliffOffset,
      rotationY: 0,
      scale: 1,
    },
    {
      id: 'cliff-corner-ne',
      propId: 'border_cliff_corner',
      x: cliffOffset,
      z: -cliffOffset,
      rotationY: -QUARTER_TURN,
      scale: 1,
    },
    {
      id: 'cliff-corner-se',
      propId: 'border_cliff_corner',
      x: cliffOffset,
      z: cliffOffset,
      rotationY: Math.PI,
      scale: 1,
    },
    {
      id: 'cliff-corner-sw',
      propId: 'border_cliff_corner',
      x: -cliffOffset,
      z: cliffOffset,
      rotationY: QUARTER_TURN,
      scale: 1,
    }
  );

  // Four broken Doric landmark pillars framing the outer corners of the central plaza.
  let pillarSeq = 1;
  for (const [sx, sz] of QUADRANT_SIGNS) {
    props.push({
      id: `pillar-${pillarSeq}`,
      propId: 'ruin_pillar',
      x: 9 * sx,
      z: 9 * sz,
      rotationY: Number(((pillarSeq - 1) * QUARTER_TURN + 0.2).toFixed(3)),
      scale: 1,
      colliderRadius: SURVIVAL_MAP_CONSTANTS.PILLAR_COLLIDER_RADIUS,
      height: SURVIVAL_MAP_CONSTANTS.PILLAR_HEIGHT,
      blocksMovement: true,
      blocksProjectiles: true,
    });
    pillarSeq += 1;
  }

  // Non-blocking decorative olive shrubs.
  let shrubSeq = 1;
  for (let q = 0; q < QUADRANT_SIGNS.length; q += 1) {
    const [sx, sz] = QUADRANT_SIGNS[q];
    for (const [tx, tz, scale] of QUADRANT_SHRUB_TEMPLATES) {
      props.push({
        id: `shrub-${shrubSeq}`,
        propId: 'olive_shrub',
        x: tx * sx,
        z: tz * sz,
        rotationY: Number((shrubSeq * 0.7).toFixed(3)),
        scale,
        blocksMovement: false,
        blocksProjectiles: false,
      });
      shrubSeq += 1;
    }
  }

  return props;
}

const RESOURCE_SPOTS = buildResourceSpots();

export const SURVIVAL_MAP_LAYOUT: SurvivalMapDefinition = {
  id: 'greek_survival_80x80',
  arenaSize: SURVIVAL_MAP_CONSTANTS.MAP_SIZE,
  tileSize: SURVIVAL_MAP_CONSTANTS.TILE_SIZE,
  safeSpawnRadius: SURVIVAL_MAP_CONSTANTS.SAFE_SPAWN_RADIUS,
  tiles: buildTiles(RESOURCE_SPOTS),
  props: buildProps(),
  resourceSpots: RESOURCE_SPOTS,
};

export function getResourceNodeObstacle(
  node: Pick<ResourceNodeSnapshot, 'resourceType' | 'x' | 'z' | 'remaining'>
): ObstacleCircle {
  const isLive = node.remaining > 0;
  if (node.resourceType === 'wood') {
    return {
      x: node.x,
      z: node.z,
      radius: SURVIVAL_MAP_CONSTANTS.WOOD_COLLIDER_RADIUS,
      height: isLive
        ? SURVIVAL_MAP_CONSTANTS.WOOD_LIVE_HEIGHT
        : SURVIVAL_MAP_CONSTANTS.WOOD_DEPLETED_HEIGHT,
      blocksMovement: true,
      blocksProjectiles: isLive,
    };
  }

  return {
    x: node.x,
    z: node.z,
    radius: SURVIVAL_MAP_CONSTANTS.STONE_COLLIDER_RADIUS,
    height: isLive
      ? SURVIVAL_MAP_CONSTANTS.STONE_LIVE_HEIGHT
      : SURVIVAL_MAP_CONSTANTS.STONE_DEPLETED_HEIGHT,
    blocksMovement: true,
    blocksProjectiles: isLive,
  };
}

export function buildSurvivalObstacleCircles(
  resourceNodes: ReadonlyArray<
    Pick<ResourceNodeSnapshot, 'resourceType' | 'x' | 'z' | 'remaining'>
  >,
  includeStaticProps = true
): ObstacleCircle[] {
  const obstacles: ObstacleCircle[] = resourceNodes.map(getResourceNodeObstacle);

  if (!includeStaticProps) {
    return obstacles;
  }

  for (const prop of SURVIVAL_MAP_LAYOUT.props) {
    if (!prop.blocksMovement && !prop.blocksProjectiles) continue;
    if (!prop.colliderRadius || prop.colliderRadius <= 0) continue;
    obstacles.push({
      x: prop.x,
      z: prop.z,
      radius: prop.colliderRadius,
      height: prop.height ?? SURVIVAL_MAP_CONSTANTS.PILLAR_HEIGHT,
      blocksMovement: Boolean(prop.blocksMovement),
      blocksProjectiles: Boolean(prop.blocksProjectiles),
    });
  }

  return obstacles;
}

/**
 * Computes shared connector sockets where 2+ chain-snappable wall/fence
 * segments meet so corner/junction pillars seal 45° and 90° joints cleanly.
 */
export function computeWallJunctionPoints(
  structures: readonly PlacedStructureSnapshot[],
  ignoreStructureId?: string,
  tolerance = 0.15
): WallJunctionPoint[] {
  const tolSq = tolerance * tolerance;
  interface Cluster {
    x: number;
    z: number;
    count: number;
    height: number;
    buildableId: string;
  }
  const clusters: Cluster[] = [];

  for (const structure of structures) {
    if (ignoreStructureId && structure.id === ignoreStructureId) continue;
    const def = getBuildableDefinition(structure.buildableId);
    if (!def || def.snapping.defaultMode !== 'chain') continue;

    const connectors = getWorldConnectors(
      def,
      structure.x,
      structure.z,
      structure.rotationY,
      structure.id
    );
    for (const conn of connectors) {
      const existing = clusters.find((c) => {
        const dx = c.x - conn.x;
        const dz = c.z - conn.z;
        return dx * dx + dz * dz <= tolSq;
      });
      if (existing) {
        existing.count += 1;
        if (def.footprint.height >= existing.height) {
          existing.height = def.footprint.height;
          existing.buildableId = def.id;
        }
      } else {
        clusters.push({
          x: conn.x,
          z: conn.z,
          count: 1,
          height: def.footprint.height,
          buildableId: def.id,
        });
      }
    }
  }

  return clusters
    .filter((c) => c.count >= 2)
    .map((c) => ({
      x: Number(c.x.toFixed(3)),
      z: Number(c.z.toFixed(3)),
      height: Number((c.height + 0.12).toFixed(3)),
      buildableId: c.buildableId,
    }));
}

export type WildernessPropId = 'olive_tree' | 'olive_shrub';

export interface WildernessPropPlacement {
  id: string;
  propId: WildernessPropId;
  x: number;
  z: number;
  rotationY: number;
  scale: number;
}

function buildWildernessOuterProps(): WildernessPropPlacement[] {
  const props: WildernessPropPlacement[] = [];
  const half = SURVIVAL_MAP_CONSTANTS.MAP_SIZE / 2;
  const minOffset = half + 4.5;
  const maxOffset = half + SURVIVAL_MAP_CONSTANTS.WILDERNESS_BORDER_BUFFER - 2.5;
  let treeSeq = 1;
  let shrubSeq = 1;

  // Deterministic ring of wild olive trees outside the ±41.5m border cliff ring (4 sides + corners).
  for (let i = 0; i < 4; i += 1) {
    const positions = [-44, -30, -16, -2, 12, 26, 40, 54];
    for (let j = 0; j < positions.length; j += 1) {
      const along = positions[j];
      const depth = minOffset + 2.5 + ((i * 7 + j * 5) % 4) * 4.5;
      const clampedDepth = Math.min(maxOffset, depth);
      const scale = Number((0.88 + ((i * 3 + j * 7) % 5) * 0.08).toFixed(2));
      const rot = Number((((i * 11 + j * 13) % 8) * (Math.PI / 4)).toFixed(3));
      const x =
        i === 0 ? along : i === 1 ? along : i === 2 ? -clampedDepth : clampedDepth;
      const z =
        i === 0 ? -clampedDepth : i === 1 ? clampedDepth : along;
      props.push({
        id: `wild-tree-${treeSeq++}`,
        propId: 'olive_tree',
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        rotationY: rot,
        scale,
      });
    }
  }

  // Four corner accent trees filling the diagonal buffer quadrants cleanly.
  const cornerCoords: ReadonlyArray<readonly [number, number]> = [
    [-52, -52],
    [52, -52],
    [-52, 52],
    [52, 52],
  ];
  for (let c = 0; c < cornerCoords.length; c += 1) {
    const [cx, cz] = cornerCoords[c];
    props.push({
      id: `wild-tree-${treeSeq++}`,
      propId: 'olive_tree',
      x: cx,
      z: cz,
      rotationY: Number((c * 1.1).toFixed(3)),
      scale: 1.08,
    });
  }

  // Scattered wild olive shrubs between the cliff back and outer tree line.
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 12; j += 1) {
      const along = -50 + j * 9 + ((i % 2) * 3);
      const depth = minOffset + ((i * 3 + j * 5) % 5) * 3.8;
      const clampedDepth = Math.min(maxOffset, depth);
      const scale = Number((0.8 + ((i + j * 3) % 4) * 0.14).toFixed(2));
      const rot = Number((((i * 7 + j * 9) % 12) * (Math.PI / 6)).toFixed(3));
      const x =
        i === 0 ? along : i === 1 ? along : i === 2 ? -clampedDepth : clampedDepth;
      const z =
        i === 0 ? -clampedDepth : i === 1 ? clampedDepth : along;
      props.push({
        id: `wild-shrub-${shrubSeq++}`,
        propId: 'olive_shrub',
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        rotationY: rot,
        scale,
      });
    }
  }

  return props;
}

export const WILDERNESS_OUTER_PROPS: readonly WildernessPropPlacement[] =
  buildWildernessOuterProps();
