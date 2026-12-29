import { describe, expect, it } from 'vitest';
import {
  buildSpatialBoxGrid,
  buildSpatialCircleGrid,
  clampMuzzleOriginToStructures,
  findEarliestBoxHit,
  findEarliestBoxHitInGrid,
  stepSweptCircleMovement,
  type CircleCollider2D,
  type WorldBox,
} from './index';

function makeBox(cx: number, cz: number, hw: number, hd: number, maxY = 2): WorldBox {
  return {
    minX: cx - hw,
    maxX: cx + hw,
    minY: 0,
    maxY,
    minZ: cz - hd,
    maxZ: cz + hd,
  };
}

describe('SpatialBoxGrid', () => {
  it('matches brute-force radius, segment DDA, and swept movement across 120+ boxes', () => {
    const boxes: WorldBox[] = [
      // Multi-cell box straddling negative & positive quadrants
      makeBox(-1.5, 2.0, 3.2, 2.5),
      // Thin wall right along cell boundary x = 4.0
      makeBox(4.0, 0.0, 0.17, 6.0),
    ];
    for (let gx = -5; gx <= 5; gx += 1) {
      for (let gz = -5; gz <= 5; gz += 1) {
        if (Math.abs(gx) <= 1 && Math.abs(gz) <= 1) {
          continue;
        }
        boxes.push(makeBox(gx * 5.2, gz * 5.2, 0.8, 0.8));
      }
    }
    expect(boxes.length).toBeGreaterThan(100);

    const grid = buildSpatialBoxGrid(boxes, 4);
    expect(grid.size).toBe(boxes.length);

    // Radius query matches brute force around negative coordinates
    const out: WorldBox[] = [];
    grid.queryPointRadius(-1.5, 2.0, 1.5, out);
    const bruteCount = boxes.filter(
      (b) => b.minX <= 0 && b.maxX >= -3 && b.minZ <= 3.5 && b.maxZ >= 0.5
    ).length;
    expect(out.length).toBe(bruteCount);

    // Long diagonal DDA ray tests match brute-force findEarliestBoxHit
    const rays: Array<[{ x: number; y: number; z: number }, { x: number; y: number; z: number }]> = [
      [{ x: -24, y: 1, z: -24 }, { x: 24, y: 1, z: 24 }],
      [{ x: -22, y: 1, z: 10 }, { x: 22, y: 1, z: -12 }],
      [{ x: 0, y: 1, z: -25 }, { x: 0, y: 1, z: 25 }],
      [{ x: -10, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }],
      [{ x: 4, y: 1, z: -20 }, { x: 4, y: 1, z: 20 }],
    ];
    for (const [start, end] of rays) {
      const expected = findEarliestBoxHit(start, end, boxes);
      const actual = findEarliestBoxHitInGrid(start, end, grid);
      if (expected === null) {
        expect(actual).toBeNull();
      } else {
        expect(actual).not.toBeNull();
        expect(actual ?? -1).toBeCloseTo(expected, 6);
      }
    }

    // Swept circle movement with boxGrid matches brute-force identically
    const bruteMove = stepSweptCircleMovement(3.2, 0.0, 4.8, 0.5, 0.38, boxes, []);
    const gridMove = stepSweptCircleMovement(3.2, 0.0, 4.8, 0.5, 0.38, boxes, [], undefined, [], grid);
    expect(gridMove.x).toBeCloseTo(bruteMove.x, 6);
    expect(gridMove.z).toBeCloseTo(bruteMove.z, 6);
  });

  it('visits corner-adjacent buckets when DDA crosses a grid corner exactly', () => {
    // Diagonal ray from (0,0) -> (8,8) crosses the corner (4,4) with tMaxX === tMaxZ === 0.5.
    // A thin box placed strictly inside cell (1,0) protruding to touch (4,4) corner must be visited.
    const cornerBox: WorldBox = {
      minX: 4.0,
      maxX: 4.2,
      minY: 0,
      maxY: 2,
      minZ: 3.9,
      maxZ: 4.0,
    };
    const grid = buildSpatialBoxGrid([cornerBox], 4);
    const hitT = findEarliestBoxHitInGrid(
      { x: 0, y: 1, z: 0 },
      { x: 8, y: 1, z: 8 },
      grid
    );
    expect(hitT).not.toBeNull();
    expect(hitT ?? -1).toBeCloseTo(0.5, 5);

    // clampMuzzleOriginToStructures with boxGrid matches linear version
    const clampedLinear = clampMuzzleOriginToStructures(
      { x: 3, y: 1, z: 3 },
      { x: 5, y: 1, z: 5 },
      [cornerBox]
    );
    const clampedGrid = clampMuzzleOriginToStructures(
      { x: 3, y: 1, z: 3 },
      { x: 5, y: 1, z: 5 },
      [],
      grid
    );
    expect(clampedGrid.x).toBeCloseTo(clampedLinear.x, 5);
    expect(clampedGrid.z).toBeCloseTo(clampedLinear.z, 5);
  });

  it('indexes static circles in SpatialCircleGrid and honors numeric bounds & excludeActorId', () => {
    const circles: CircleCollider2D[] = [
      { id: 'tree-1', x: 2.0, z: 2.0, radius: 0.7 },
      { id: 'tree-2', x: -6.0, z: 1.5, radius: 1.1 },
      { id: 'tree-3', x: 18.0, z: -14.0, radius: 0.9 },
    ];
    const circleGrid = buildSpatialCircleGrid(circles, 4);
    expect(circleGrid.size).toBe(3);

    const out: CircleCollider2D[] = [];
    circleGrid.queryPointRadius(1.8, 2.1, 0.5, out);
    expect(out.map((c) => c.id)).toEqual(['tree-1']);

    // Actor list contains self overlapping at (0,0); excludeActorId skips self
    const actors: CircleCollider2D[] = [
      { id: 'self', x: 0, z: 0, radius: 0.38 },
      { id: 'other', x: 5, z: 5, radius: 0.38 },
    ];
    const moved = stepSweptCircleMovement(
      0,
      0,
      20,
      0,
      0.38,
      [],
      actors,
      10,
      circles,
      undefined,
      { excludeActorId: 'self', staticCircleGrid: circleGrid }
    );
    expect(moved.x).toBeCloseTo(10, 5);
    expect(moved.z).toBeCloseTo(0, 5);
  });
});
