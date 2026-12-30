import {
  computeOccupiedCellRange,
  getStructureDefinition,
  type GridCellRange,
  type StructureDefinitionResolver,
  type StructureSnapshot,
} from '../building';
import type { CircleCollider2D, WorldBox } from '../collision';
import { WORLD_GRID_CONFIG } from '../world';

export const CELL_WALKABLE = 0;
export const CELL_MAP_BLOCKED = 1;
export const CELL_STRUCTURE = 2;
export const CELL_GOAL = 3;

export type FlowGuidanceMode = 'maze' | 'breach' | 'at_goal';

export interface FlowGuidance {
  readonly mode: FlowGuidanceMode;
  readonly dirX: number;
  readonly dirZ: number;
  readonly blockingStructureId: string | null;
}

export interface FlowFieldInput {
  readonly mapSize: number;
  readonly movementBoxes?: readonly WorldBox[];
  readonly movementCircles?: readonly CircleCollider2D[];
  readonly structures: readonly StructureSnapshot[];
  readonly resolveDefinition?: StructureDefinitionResolver;
  readonly targetX?: number;
  readonly targetZ?: number;
  readonly sectorBounds?: GridCellRange;
  readonly goalStructureId?: string;
}

export interface FlowFieldResult {
  readonly gridSize: number;
  readonly halfExtent: number;
  readonly cellType: Uint8Array;
  readonly walkableDist: Float64Array;
  readonly walkableNextCell: Int32Array;
  readonly breachDist: Float64Array;
  readonly breachNextCell: Int32Array;
  readonly blockingStructureAtCell: ReadonlyMap<number, string>;
  worldToCell(worldX: number, worldZ: number): { cx: number; cz: number; idx: number };
  cellCenterWorld(idx: number): { x: number; z: number };
  sampleGuidance(worldX: number, worldZ: number): FlowGuidance;
}

const SQRT2 = Math.SQRT2;
const DIR_DX = new Int8Array([0, 1, 0, -1, 1, 1, -1, -1]);
const DIR_DZ = new Int8Array([-1, 0, 1, 0, -1, 1, 1, -1]);
const DIR_LEN = new Float64Array([1, 1, 1, 1, SQRT2, SQRT2, SQRT2, SQRT2]);

class MinHeap {
  private nodes: Int32Array;
  private priorities: Float64Array;
  private length = 0;

  constructor(initialCapacity = 256) {
    this.nodes = new Int32Array(initialCapacity);
    this.priorities = new Float64Array(initialCapacity);
  }

  get size(): number {
    return this.length;
  }

  push(node: number, priority: number): void {
    if (this.length >= this.nodes.length) {
      this.grow();
    }
    let i = this.length;
    this.length += 1;
    this.nodes[i] = node;
    this.priorities[i] = priority;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.priorities[parent] <= this.priorities[i]) {
        break;
      }
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    if (this.length === 0) {
      return -1;
    }
    const topNode = this.nodes[0];
    this.length -= 1;
    if (this.length > 0) {
      this.nodes[0] = this.nodes[this.length];
      this.priorities[0] = this.priorities[this.length];
      this.siftDown(0);
    }
    return topNode;
  }

  private grow(): void {
    const nextCap = this.nodes.length * 2;
    const nextNodes = new Int32Array(nextCap);
    const nextPriorities = new Float64Array(nextCap);
    nextNodes.set(this.nodes);
    nextPriorities.set(this.priorities);
    this.nodes = nextNodes;
    this.priorities = nextPriorities;
  }

  private siftDown(i: number): void {
    const n = this.length;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && this.priorities[left] < this.priorities[smallest]) {
        smallest = left;
      }
      if (right < n && this.priorities[right] < this.priorities[smallest]) {
        smallest = right;
      }
      if (smallest === i) {
        break;
      }
      this.swap(i, smallest);
      i = smallest;
    }
  }

  private swap(a: number, b: number): void {
    const tn = this.nodes[a];
    this.nodes[a] = this.nodes[b];
    this.nodes[b] = tn;
    const tp = this.priorities[a];
    this.priorities[a] = this.priorities[b];
    this.priorities[b] = tp;
  }
}

interface DijkstraOutput {
  dist: Float64Array;
  next: Int32Array;
  firstBlocker: Int32Array;
}

function runDijkstra(
  gridSize: number,
  goalIndices: readonly number[],
  cellType: Uint8Array,
  traversalCost: Float64Array,
  cellHasBlocker: Uint8Array,
  allowStructures: boolean
): DijkstraOutput {
  const total = gridSize * gridSize;
  const dist = new Float64Array(total);
  const next = new Int32Array(total);
  const firstBlocker = new Int32Array(total);
  const visited = new Uint8Array(total);
  dist.fill(Infinity);
  next.fill(-1);
  firstBlocker.fill(-1);

  const heap = new MinHeap(Math.max(256, goalIndices.length * 4));
  for (const gIdx of goalIndices) {
    dist[gIdx] = 0;
    next[gIdx] = gIdx;
    firstBlocker[gIdx] = allowStructures && cellHasBlocker[gIdx] === 1 ? gIdx : -1;
    heap.push(gIdx, 0);
  }

  while (heap.size > 0) {
    const currIdx = heap.pop();
    if (currIdx === -1 || visited[currIdx] !== 0) {
      continue;
    }
    visited[currIdx] = 1;
    const currDist = dist[currIdx];
    const currBlocker =
      allowStructures && cellHasBlocker[currIdx] === 1 ? currIdx : firstBlocker[currIdx];

    const cx = currIdx % gridSize;
    const cz = (currIdx - cx) / gridSize;

    for (let d = 0; d < 8; d += 1) {
      const dx = DIR_DX[d];
      const dz = DIR_DZ[d];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= gridSize || nz >= gridSize) {
        continue;
      }
      const nIdx = nz * gridSize + nx;
      if (visited[nIdx] !== 0) {
        continue;
      }
      const nType = cellType[nIdx];
      if (nType === CELL_MAP_BLOCKED) {
        continue;
      }
      if (!allowStructures && nType === CELL_STRUCTURE) {
        continue;
      }

      // Guard against diagonal corner-cutting across walls or map blockers
      if (dx !== 0 && dz !== 0) {
        const adjA = cellType[cz * gridSize + nx];
        const adjB = cellType[nz * gridSize + cx];
        const blockedA = adjA === CELL_MAP_BLOCKED || (!allowStructures && adjA === CELL_STRUCTURE);
        const blockedB = adjB === CELL_MAP_BLOCKED || (!allowStructures && adjB === CELL_STRUCTURE);
        if (blockedA || blockedB) {
          continue;
        }
      }

      const nextCost = currDist + DIR_LEN[d] + traversalCost[nIdx];
      if (nextCost < dist[nIdx]) {
        dist[nIdx] = nextCost;
        next[nIdx] = currIdx;
        if (allowStructures) {
          firstBlocker[nIdx] = currBlocker;
        }
        heap.push(nIdx, nextCost);
      }
    }
  }

  return { dist, next, firstBlocker };
}

/**
 * Builds a deterministic dual-pass 1m × 1m Dijkstra flow field targeting the center base
 * (or specified target coordinate).
 *
 * - Pass 1 (`walkableDist`): strictly unobstructed walkable cells (including open gates).
 *   If ANY maze/corridor path exists, NPCs follow it cleanly without attacking walls.
 * - Pass 2 (`breachDist`): traverses destructible structures weighted by `pathCostWeight`
 *   so when completely walled off, NPCs naturally converge on closed gates (lower cost)
 *   or the shortest breach point through walls.
 */
export function buildDualPassFlowField(input: FlowFieldInput): FlowFieldResult {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  const gridSize = Math.max(8, Math.round(input.mapSize / cellSize));
  const halfExtent = gridSize / 2;
  const total = gridSize * gridSize;

  const cellType = new Uint8Array(total);
  const traversalCost = new Float64Array(total);
  const cellHasBlocker = new Uint8Array(total);
  const blockingStructureAtCell = new Map<number, string>();
  const resolveDef = input.resolveDefinition ?? getStructureDefinition;

  const toGridIdx = (ix: number, iz: number): number => {
    const cx = Math.max(0, Math.min(gridSize - 1, ix + halfExtent));
    const cz = Math.max(0, Math.min(gridSize - 1, iz + halfExtent));
    return cz * gridSize + cx;
  };

  const worldToCell = (worldX: number, worldZ: number) => {
    const ix = Math.floor(worldX / cellSize);
    const iz = Math.floor(worldZ / cellSize);
    const cx = Math.max(0, Math.min(gridSize - 1, ix + halfExtent));
    const cz = Math.max(0, Math.min(gridSize - 1, iz + halfExtent));
    return { cx, cz, idx: cz * gridSize + cx };
  };

  const cellCenterWorld = (idx: number) => {
    const cx = idx % gridSize;
    const cz = (idx - cx) / gridSize;
    return {
      x: (cx - halfExtent + 0.5) * cellSize,
      z: (cz - halfExtent + 0.5) * cellSize,
    };
  };

  // 1a. Optional sector boundary clamp for isolated Tower Defense quadrants
  if (input.sectorBounds) {
    const sb = input.sectorBounds;
    for (let iz = -halfExtent; iz < halfExtent; iz += 1) {
      for (let ix = -halfExtent; ix < halfExtent; ix += 1) {
        if (ix < sb.minX || ix >= sb.maxX || iz < sb.minZ || iz >= sb.maxZ) {
          cellType[toGridIdx(ix, iz)] = CELL_MAP_BLOCKED;
        }
      }
    }
  }

  // 1b. Mark static map obstacles
  for (const box of input.movementBoxes ?? []) {
    const minIx = Math.floor(box.minX / cellSize);
    const maxIx = Math.ceil(box.maxX / cellSize) - 1;
    const minIz = Math.floor(box.minZ / cellSize);
    const maxIz = Math.ceil(box.maxZ / cellSize) - 1;
    for (let iz = minIz; iz <= maxIz; iz += 1) {
      for (let ix = minIx; ix <= maxIx; ix += 1) {
        if (ix >= -halfExtent && ix < halfExtent && iz >= -halfExtent && iz < halfExtent) {
          cellType[toGridIdx(ix, iz)] = CELL_MAP_BLOCKED;
        }
      }
    }
  }

  for (const circle of input.movementCircles ?? []) {
    const rPad = Math.max(0.25, circle.radius);
    const minIx = Math.floor((circle.x - rPad) / cellSize);
    const maxIx = Math.ceil((circle.x + rPad) / cellSize) - 1;
    const minIz = Math.floor((circle.z - rPad) / cellSize);
    const maxIz = Math.ceil((circle.z + rPad) / cellSize) - 1;
    for (let iz = minIz; iz <= maxIz; iz += 1) {
      for (let ix = minIx; ix <= maxIx; ix += 1) {
        if (ix < -halfExtent || ix >= halfExtent || iz < -halfExtent || iz >= halfExtent) {
          continue;
        }
        const cellX = (ix + 0.5) * cellSize;
        const cellZ = (iz + 0.5) * cellSize;
        if (Math.hypot(cellX - circle.x, cellZ - circle.z) <= rPad + 0.25) {
          cellType[toGridIdx(ix, iz)] = CELL_MAP_BLOCKED;
        }
      }
    }
  }

  // 2. Mark structures & identify center base goal cells
  const goalIndices: number[] = [];
  for (const structure of input.structures) {
    const def = resolveDef(structure.structureId);
    if (!def) {
      continue;
    }

    const range = computeOccupiedCellRange(def, structure.x, structure.z, structure.rotationY);
    const isTargetGoal = input.goalStructureId
      ? structure.id === input.goalStructureId
      : Boolean(def.isCenterBase);
    if (isTargetGoal) {
      for (let iz = range.minZ; iz < range.maxZ; iz += 1) {
        for (let ix = range.minX; ix < range.maxX; ix += 1) {
          if (ix < -halfExtent || ix >= halfExtent || iz < -halfExtent || iz >= halfExtent) {
            continue;
          }
          const idx = toGridIdx(ix, iz);
          cellType[idx] = CELL_GOAL;
          traversalCost[idx] = 0;
          cellHasBlocker[idx] = 1;
          blockingStructureAtCell.set(idx, structure.id);
          goalIndices.push(idx);
        }
      }
      continue;
    }

    // Open gates leave their cells fully walkable so NPCs rush straight through!
    const isOpenGate =
      Boolean(def.interaction) &&
      structure.interactionState === 'open' &&
      def.interaction?.blocksMovementWhenOpen === false;
    if (isOpenGate) {
      continue;
    }

    const weight = Math.max(2, def.pathCostWeight ?? 20);
    for (let iz = range.minZ; iz < range.maxZ; iz += 1) {
      for (let ix = range.minX; ix < range.maxX; ix += 1) {
        if (ix < -halfExtent || ix >= halfExtent || iz < -halfExtent || iz >= halfExtent) {
          continue;
        }
        const idx = toGridIdx(ix, iz);
        if (cellType[idx] === CELL_GOAL) {
          continue;
        }
        cellType[idx] = CELL_STRUCTURE;
        traversalCost[idx] = weight;
        cellHasBlocker[idx] = 1;
        blockingStructureAtCell.set(idx, structure.id);
      }
    }
  }

  // Fallback goal cell if no center base structure is placed yet
  if (goalIndices.length === 0) {
    const targetCell = worldToCell(input.targetX ?? 0, input.targetZ ?? 0);
    cellType[targetCell.idx] = CELL_GOAL;
    traversalCost[targetCell.idx] = 0;
    goalIndices.push(targetCell.idx);
  }

  // Pass 1: unobstructed maze pathfinding
  const walkable = runDijkstra(
    gridSize,
    goalIndices,
    cellType,
    traversalCost,
    cellHasBlocker,
    false
  );
  // Pass 2: lazy weighted breach pathfinding through destructible structures
  let breachCache: DijkstraOutput | null = null;
  const ensureBreach = (): DijkstraOutput => {
    if (!breachCache) {
      breachCache = runDijkstra(
        gridSize,
        goalIndices,
        cellType,
        traversalCost,
        cellHasBlocker,
        true
      );
    }
    return breachCache;
  };

  const sampleGuidance = (worldX: number, worldZ: number): FlowGuidance => {
    const { idx } = worldToCell(worldX, worldZ);
    if (cellType[idx] === CELL_GOAL) {
      return {
        mode: 'at_goal',
        dirX: 0,
        dirZ: 0,
        blockingStructureId: blockingStructureAtCell.get(idx) ?? null,
      };
    }

    // If standing inside an unreachable cell (rare edge case next to map cliff), check breach field lazily
    let nextIdx = -1;
    let mode: FlowGuidanceMode = 'maze';
    let blockingStructureId: string | null = null;
    if (Number.isFinite(walkable.dist[idx])) {
      mode = 'maze';
      nextIdx = walkable.next[idx];
    } else {
      const breach = ensureBreach();
      if (Number.isFinite(breach.dist[idx])) {
        mode = 'breach';
        nextIdx = breach.next[idx];
        const blockerCell = breach.firstBlocker[idx];
        blockingStructureId =
          blockerCell !== -1 ? (blockingStructureAtCell.get(blockerCell) ?? null) : null;
      }
    }

    if (nextIdx === -1) {
      const tx = input.targetX ?? 0;
      const tz = input.targetZ ?? 0;
      const dx = tx - worldX;
      const dz = tz - worldZ;
      const len = Math.hypot(dx, dz) || 1;
      return { mode: 'breach', dirX: dx / len, dirZ: dz / len, blockingStructureId: null };
    }

    const targetPt = cellCenterWorld(nextIdx);
    const dx = targetPt.x - worldX;
    const dz = targetPt.z - worldZ;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) {
      return {
        mode: cellType[nextIdx] === CELL_GOAL ? 'at_goal' : mode,
        dirX: 0,
        dirZ: 0,
        blockingStructureId,
      };
    }

    return {
      mode,
      dirX: dx / len,
      dirZ: dz / len,
      blockingStructureId,
    };
  };

  return {
    gridSize,
    halfExtent,
    cellType,
    walkableDist: walkable.dist,
    walkableNextCell: walkable.next,
    get breachDist(): Float64Array {
      return ensureBreach().dist;
    },
    get breachNextCell(): Int32Array {
      return ensureBreach().next;
    },
    blockingStructureAtCell,
    worldToCell,
    cellCenterWorld,
    sampleGuidance,
  };
}
