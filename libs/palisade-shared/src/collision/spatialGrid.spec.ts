import { describe, expect, it } from 'vitest';
import {
  buildSpatialBoxGrid,
  findEarliestBoxHit,
  findEarliestBoxHitInGrid,
  stepSweptCircleMovement,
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
});
