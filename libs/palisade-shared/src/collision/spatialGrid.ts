import type { CircleCollider2D, WorldBox } from './types';

const CELL_KEY_BIAS = 32768;
const SMALL_SEGMENT_CELL_LIMIT = 16;

function packCellKey(cx: number, cz: number): number {
  return ((cx + CELL_KEY_BIAS) << 16) | ((cz + CELL_KEY_BIAS) & 0xffff);
}

/**
 * Lightweight 2D uniform spatial grid indexing static/cached `WorldBox` colliders
 * in XZ space for O(1) radius queries and O(length / cellSize) segment queries.
 */
export class SpatialBoxGrid {
  readonly size: number;
  private readonly boxes: readonly WorldBox[];
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly buckets = new Map<number, number[]>();
  private readonly visitedStamp: Uint32Array;
  private stamp = 0;

  constructor(boxes: readonly WorldBox[], cellSize = 4) {
    this.boxes = boxes;
    this.size = boxes.length;
    this.cellSize = cellSize > 0 ? cellSize : 4;
    this.invCellSize = 1 / this.cellSize;
    this.visitedStamp = new Uint32Array(boxes.length);

    for (let i = 0; i < boxes.length; i += 1) {
      this.insertBoxIndex(i, boxes[i]);
    }
  }

  queryPointRadius(x: number, z: number, radius: number, out: WorldBox[]): WorldBox[] {
    out.length = 0;
    if (this.size === 0) {
      return out;
    }

    const r = Math.max(0, radius);
    const minX = x - r;
    const maxX = x + r;
    const minZ = z - r;
    const maxZ = z + r;
    const minCx = Math.floor(minX * this.invCellSize);
    const maxCx = Math.floor(maxX * this.invCellSize);
    const minCz = Math.floor(minZ * this.invCellSize);
    const maxCz = Math.floor(maxZ * this.invCellSize);
    const stamp = this.nextStamp();

    for (let cz = minCz; cz <= maxCz; cz += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const bucket = this.buckets.get(packCellKey(cx, cz));
        if (!bucket) {
          continue;
        }
        this.collectBucketOverlapping(bucket, minX, maxX, minZ, maxZ, stamp, out);
      }
    }
    return out;
  }

  querySegment(
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    out: WorldBox[]
  ): WorldBox[] {
    out.length = 0;
    if (this.size === 0) {
      return out;
    }

    const segMinX = Math.min(startX, endX);
    const segMaxX = Math.max(startX, endX);
    const segMinZ = Math.min(startZ, endZ);
    const segMaxZ = Math.max(startZ, endZ);
    const minCx = Math.floor(segMinX * this.invCellSize);
    const maxCx = Math.floor(segMaxX * this.invCellSize);
    const minCz = Math.floor(segMinZ * this.invCellSize);
    const maxCz = Math.floor(segMaxZ * this.invCellSize);
    const cellCount = (maxCx - minCx + 1) * (maxCz - minCz + 1);
    const stamp = this.nextStamp();

    if (cellCount <= SMALL_SEGMENT_CELL_LIMIT) {
      for (let cz = minCz; cz <= maxCz; cz += 1) {
        for (let cx = minCx; cx <= maxCx; cx += 1) {
          const bucket = this.buckets.get(packCellKey(cx, cz));
          if (!bucket) {
            continue;
          }
          this.collectBucketOverlapping(bucket, segMinX, segMaxX, segMinZ, segMaxZ, stamp, out);
        }
      }
      return out;
    }

    this.traverseSegmentDda(
      startX,
      startZ,
      endX,
      endZ,
      segMinX,
      segMaxX,
      segMinZ,
      segMaxZ,
      stamp,
      out
    );
    return out;
  }

  private insertBoxIndex(index: number, box: WorldBox): void {
    const minCx = Math.floor(box.minX * this.invCellSize);
    const maxCx = Math.floor(box.maxX * this.invCellSize);
    const minCz = Math.floor(box.minZ * this.invCellSize);
    const maxCz = Math.floor(box.maxZ * this.invCellSize);
    for (let cz = minCz; cz <= maxCz; cz += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const key = packCellKey(cx, cz);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = [];
          this.buckets.set(key, bucket);
        }
        bucket.push(index);
      }
    }
  }

  private nextStamp(): number {
    if (this.stamp === 0xffffffff) {
      this.visitedStamp.fill(0);
      this.stamp = 1;
      return 1;
    }
    this.stamp += 1;
    return this.stamp;
  }

  private collectBucketOverlapping(
    bucket: readonly number[],
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    stamp: number,
    out: WorldBox[]
  ): void {
    for (let i = 0; i < bucket.length; i += 1) {
      const idx = bucket[i];
      if (this.visitedStamp[idx] === stamp) {
        continue;
      }
      this.visitedStamp[idx] = stamp;
      const box = this.boxes[idx];
      if (box.minX <= maxX && box.maxX >= minX && box.minZ <= maxZ && box.maxZ >= minZ) {
        out.push(box);
      }
    }
  }

  private traverseSegmentDda(
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    segMinX: number,
    segMaxX: number,
    segMinZ: number,
    segMaxZ: number,
    stamp: number,
    out: WorldBox[]
  ): void {
    let cx = Math.floor(startX * this.invCellSize);
    let cz = Math.floor(startZ * this.invCellSize);
    const endCx = Math.floor(endX * this.invCellSize);
    const endCz = Math.floor(endZ * this.invCellSize);

    const dx = endX - startX;
    const dz = endZ - startZ;
    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    const nextBoundX = stepX > 0 ? (cx + 1) * this.cellSize : cx * this.cellSize;
    const nextBoundZ = stepZ > 0 ? (cz + 1) * this.cellSize : cz * this.cellSize;

    let tMaxX = stepX !== 0 ? (nextBoundX - startX) / dx : Infinity;
    let tMaxZ = stepZ !== 0 ? (nextBoundZ - startZ) / dz : Infinity;
    const tDeltaX = stepX !== 0 ? Math.abs(this.cellSize / dx) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(this.cellSize / dz) : Infinity;

    const maxSteps = Math.abs(endCx - cx) + Math.abs(endCz - cz) + 2;
    for (let step = 0; step < maxSteps; step += 1) {
      const bucket = this.buckets.get(packCellKey(cx, cz));
      if (bucket) {
        this.collectBucketOverlapping(bucket, segMinX, segMaxX, segMinZ, segMaxZ, stamp, out);
      }
      if (cx === endCx && cz === endCz) {
        break;
      }
      if (stepX !== 0 && stepZ !== 0 && Math.abs(tMaxX - tMaxZ) < 1e-9) {
        const bucketX = this.buckets.get(packCellKey(cx + stepX, cz));
        if (bucketX) {
          this.collectBucketOverlapping(bucketX, segMinX, segMaxX, segMinZ, segMaxZ, stamp, out);
        }
        const bucketZ = this.buckets.get(packCellKey(cx, cz + stepZ));
        if (bucketZ) {
          this.collectBucketOverlapping(bucketZ, segMinX, segMaxX, segMinZ, segMaxZ, stamp, out);
        }
        cx += stepX;
        cz += stepZ;
        tMaxX += tDeltaX;
        tMaxZ += tDeltaZ;
      } else if (tMaxX < tMaxZ) {
        cx += stepX;
        tMaxX += tDeltaX;
      } else {
        cz += stepZ;
        tMaxZ += tDeltaZ;
      }
    }
  }
}

/**
 * Lightweight 2D uniform spatial grid indexing static horizontal `CircleCollider2D`
 * colliders (e.g. tree trunks, boulders) in XZ space for O(1) radius queries.
 */
export class SpatialCircleGrid {
  readonly size: number;
  private readonly circles: readonly CircleCollider2D[];
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly buckets = new Map<number, number[]>();
  private readonly visitedStamp: Uint32Array;
  private stamp = 0;

  constructor(circles: readonly CircleCollider2D[], cellSize = 4) {
    this.circles = circles;
    this.size = circles.length;
    this.cellSize = cellSize > 0 ? cellSize : 4;
    this.invCellSize = 1 / this.cellSize;
    this.visitedStamp = new Uint32Array(circles.length);

    for (let i = 0; i < circles.length; i += 1) {
      this.insertCircleIndex(i, circles[i]);
    }
  }

  queryPointRadius(
    x: number,
    z: number,
    radius: number,
    out: CircleCollider2D[]
  ): CircleCollider2D[] {
    out.length = 0;
    if (this.size === 0) {
      return out;
    }

    const r = Math.max(0, radius);
    const minCx = Math.floor((x - r) * this.invCellSize);
    const maxCx = Math.floor((x + r) * this.invCellSize);
    const minCz = Math.floor((z - r) * this.invCellSize);
    const maxCz = Math.floor((z + r) * this.invCellSize);
    const stamp = this.nextStamp();

    for (let cz = minCz; cz <= maxCz; cz += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const bucket = this.buckets.get(packCellKey(cx, cz));
        if (!bucket) {
          continue;
        }
        this.collectBucketOverlapping(bucket, x, z, r, stamp, out);
      }
    }
    return out;
  }

  private insertCircleIndex(index: number, circle: CircleCollider2D): void {
    const minCx = Math.floor((circle.x - circle.radius) * this.invCellSize);
    const maxCx = Math.floor((circle.x + circle.radius) * this.invCellSize);
    const minCz = Math.floor((circle.z - circle.radius) * this.invCellSize);
    const maxCz = Math.floor((circle.z + circle.radius) * this.invCellSize);
    for (let cz = minCz; cz <= maxCz; cz += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const key = packCellKey(cx, cz);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = [];
          this.buckets.set(key, bucket);
        }
        bucket.push(index);
      }
    }
  }

  private nextStamp(): number {
    if (this.stamp === 0xffffffff) {
      this.visitedStamp.fill(0);
      this.stamp = 1;
      return 1;
    }
    this.stamp += 1;
    return this.stamp;
  }

  private collectBucketOverlapping(
    bucket: readonly number[],
    x: number,
    z: number,
    r: number,
    stamp: number,
    out: CircleCollider2D[]
  ): void {
    for (let i = 0; i < bucket.length; i += 1) {
      const idx = bucket[i];
      if (this.visitedStamp[idx] === stamp) {
        continue;
      }
      this.visitedStamp[idx] = stamp;
      const circle = this.circles[idx];
      const dx = circle.x - x;
      const dz = circle.z - z;
      const maxDist = circle.radius + r;
      if (dx * dx + dz * dz <= maxDist * maxDist) {
        out.push(circle);
      }
    }
  }
}

export function buildSpatialBoxGrid(
  boxes: readonly WorldBox[],
  cellSize = 4
): SpatialBoxGrid {
  return new SpatialBoxGrid(boxes, cellSize);
}

export function buildSpatialCircleGrid(
  circles: readonly CircleCollider2D[],
  cellSize = 4
): SpatialCircleGrid {
  return new SpatialCircleGrid(circles, cellSize);
}
