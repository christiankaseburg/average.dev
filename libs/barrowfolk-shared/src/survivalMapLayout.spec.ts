import { describe, expect, it } from 'vitest';
import { SURVIVAL_MAP_CONSTANTS } from './constants';
import {
  SURVIVAL_MAP_LAYOUT,
  WILDERNESS_OUTER_PROPS,
  buildSurvivalObstacleCircles,
  computeWallJunctionPoints,
  getResourceNodeObstacle,
} from './survivalMapLayout';
import type { PlacedStructureSnapshot } from './types';

describe('survivalMapLayout', () => {
  it('defines an 80x80 grid-snapped map with balanced resource spots clear of spawn and edges', () => {
    const { arenaSize, tileSize, safeSpawnRadius, tiles, props, resourceSpots } =
      SURVIVAL_MAP_LAYOUT;
    const half = arenaSize / 2;

    expect(arenaSize).toBe(SURVIVAL_MAP_CONSTANTS.MAP_SIZE);
    expect(tileSize).toBe(2);
    expect(resourceSpots).toHaveLength(24);

    const wood = resourceSpots.filter((s) => s.resourceType === 'wood');
    const stone = resourceSpots.filter((s) => s.resourceType === 'stone');
    expect(wood).toHaveLength(12);
    expect(stone).toHaveLength(12);

    const tileKeys = new Set<string>();
    for (const tile of tiles) {
      const key = `${tile.x},${tile.z}`;
      expect(tileKeys.has(key)).toBe(false);
      tileKeys.add(key);
      expect(Math.abs(tile.x)).toBeLessThanOrEqual(half - 1);
      expect(Math.abs(tile.z)).toBeLessThanOrEqual(half - 1);
      expect(Math.abs(tile.x) % 2).toBe(1);
      expect(Math.abs(tile.z) % 2).toBe(1);
    }

    expect(tileKeys.size).toBe(1600);

    for (let i = 0; i < resourceSpots.length; i += 1) {
      const a = resourceSpots[i];
      const distFromOrigin = Math.hypot(a.x, a.z);
      expect(distFromOrigin).toBeGreaterThan(safeSpawnRadius + 1);
      expect(distFromOrigin).toBeLessThanOrEqual(half - 5.5);

      for (let j = i + 1; j < resourceSpots.length; j += 1) {
        const b = resourceSpots[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(4);
      }
    }

    const borderCliffs = props.filter((p) => p.propId === 'border_cliff');
    const borderCorners = props.filter((p) => p.propId === 'border_cliff_corner');
    const ruinPillars = props.filter((p) => p.propId === 'ruin_pillar');
    expect(borderCliffs).toHaveLength(80);
    expect(borderCorners).toHaveLength(4);
    for (const corner of borderCorners) {
      expect(Math.abs(corner.x)).toBeCloseTo(half + 0.75);
      expect(Math.abs(corner.z)).toBeCloseTo(half + 0.75);
    }
    expect(ruinPillars).toHaveLength(4);
  });

  it('builds height-aware obstacles for live and depleted resource nodes and static pillars', () => {
    const liveTree = getResourceNodeObstacle({
      resourceType: 'wood',
      x: 13,
      z: 7,
      remaining: 6,
    });
    expect(liveTree.blocksMovement).toBe(true);
    expect(liveTree.blocksProjectiles).toBe(true);
    expect(liveTree.height).toBe(SURVIVAL_MAP_CONSTANTS.WOOD_LIVE_HEIGHT);

    const depletedStump = getResourceNodeObstacle({
      resourceType: 'wood',
      x: 13,
      z: 7,
      remaining: 0,
    });
    expect(depletedStump.blocksMovement).toBe(true);
    expect(depletedStump.blocksProjectiles).toBe(false);
    expect(depletedStump.height).toBe(SURVIVAL_MAP_CONSTANTS.WOOD_DEPLETED_HEIGHT);

    const liveBoulder = getResourceNodeObstacle({
      resourceType: 'stone',
      x: 7,
      z: 15,
      remaining: 4,
    });
    expect(liveBoulder.blocksProjectiles).toBe(true);

    const depletedRubble = getResourceNodeObstacle({
      resourceType: 'stone',
      x: 7,
      z: 15,
      remaining: 0,
    });
    expect(depletedRubble.blocksMovement).toBe(true);
    expect(depletedRubble.blocksProjectiles).toBe(false);

    const all = buildSurvivalObstacleCircles(
      [{ resourceType: 'wood', x: 13, z: 7, remaining: 6 }],
      true
    );
    expect(all).toHaveLength(5); // 1 tree + 4 ruin pillars
  });

  it('computes shared junction pillar points where 2+ snapped walls meet', () => {
    const walls: PlacedStructureSnapshot[] = [
      {
        id: 'w-1',
        buildableId: 'limestone_wall',
        x: 0,
        y: 0,
        z: 0,
        rotationY: 0,
        ownerSessionId: 'p-1',
        createdAt: 1,
        health: 320,
        maxHealth: 320,
      },
      {
        id: 'w-2',
        buildableId: 'limestone_wall',
        x: 1,
        y: 0,
        z: 1,
        rotationY: -Math.PI / 2,
        ownerSessionId: 'p-1',
        createdAt: 2,
        health: 320,
        maxHealth: 320,
      },
      {
        id: 'w-3',
        buildableId: 'wood_fence',
        x: 10,
        y: 0,
        z: 0,
        rotationY: 0,
        ownerSessionId: 'p-1',
        createdAt: 3,
        health: 120,
        maxHealth: 120,
      },
    ];

    const junctions = computeWallJunctionPoints(walls);
    expect(junctions).toHaveLength(1);
    expect(junctions[0].x).toBeCloseTo(1, 3);
    expect(junctions[0].z).toBeCloseTo(0, 3);
    expect(junctions[0].buildableId).toBe('limestone_wall');
    expect(junctions[0].height).toBeCloseTo(2.12, 3);

    expect(computeWallJunctionPoints(walls, 'w-2')).toHaveLength(0);
  });

  it('places all outer wilderness foliage strictly outside the border cliffs and inside the 30m buffer', () => {
    const minEdge = SURVIVAL_MAP_CONSTANTS.MAP_SIZE / 2 + 2;
    const maxEdge =
      SURVIVAL_MAP_CONSTANTS.MAP_SIZE / 2 +
      SURVIVAL_MAP_CONSTANTS.WILDERNESS_BORDER_BUFFER;

    expect(WILDERNESS_OUTER_PROPS.length).toBeGreaterThan(0);
    for (const prop of WILDERNESS_OUTER_PROPS) {
      const chebyshev = Math.max(Math.abs(prop.x), Math.abs(prop.z));
      expect(chebyshev).toBeGreaterThan(minEdge);
      expect(chebyshev).toBeLessThan(maxEdge);
    }
  });
});
