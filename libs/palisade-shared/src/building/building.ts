import { UV_MAP_CONFIG, WORLD_GRID_CONFIG, normalizeYaw } from '../world';
import { getStructureDefinition } from './structureSpec';
import type {
  PlaceStructuresPayload,
  RemoveStructurePayload,
  RemoveStructuresBatchPayload,
  StructureDefinition,
  StructureGridFootprint,
  StructurePlacementInput,
  StructureSnapshot,
  UpgradeStructuresPayload,
} from './types';

/**
 * Half-open integer grid-cell interval `[minX, maxX) × [minZ, maxZ)`.
 */
export interface GridCellRange {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SnappedPlacement {
  x: number;
  z: number;
  rotationY: number;
}

export type PlacementEvaluationStatus = 'valid' | 'existing_anchor' | 'blocked';

export type WallDragMode = 'line' | 'box';

export interface EvaluatedPlacement extends SnappedPlacement {
  structureId: string;
  isValid: boolean;
  status: PlacementEvaluationStatus;
}

export interface ValidatedPlacement extends SnappedPlacement {
  structureId: string;
}

export type RejectedPlacementReason =
  | 'unknown_structure'
  | 'out_of_bounds'
  | 'overlap'
  | 'blocked_by_map';

export interface RejectedPlacement {
  structureId: string;
  reason: RejectedPlacementReason;
}

export interface ApplyValidatedPlacementsResult {
  accepted: ValidatedPlacement[];
  rejected: RejectedPlacement[];
}

export type StructureFootprintRef = Pick<
  StructureSnapshot,
  'structureId' | 'x' | 'z' | 'rotationY'
>;

export type StructureDefinitionResolver = (id: string) => StructureDefinition | undefined;

const QUARTER_TURN = Math.PI / 2;
const OCCUPANCY_KEY_BIAS = 32768;

function packOccupancyKey(cx: number, cz: number): number {
  return ((cx + OCCUPANCY_KEY_BIAS) << 16) | ((cz + OCCUPANCY_KEY_BIAS) & 0xffff);
}

interface IndexedStructureRange {
  readonly range: GridCellRange;
  readonly def: StructureDefinition;
}

class CellOccupancyIndex {
  private readonly cells = new Map<number, IndexedStructureRange[]>();
  private readonly blockedCells = new Set<number>();

  insertBlockedRanges(ranges: readonly GridCellRange[]): void {
    for (let i = 0; i < ranges.length; i += 1) {
      const range = ranges[i];
      for (let cz = range.minZ; cz < range.maxZ; cz += 1) {
        for (let cx = range.minX; cx < range.maxX; cx += 1) {
          this.blockedCells.add(packOccupancyKey(cx, cz));
        }
      }
    }
  }

  isRangeBlockedByMap(range: GridCellRange): boolean {
    if (this.blockedCells.size === 0) {
      return false;
    }
    for (let cz = range.minZ; cz < range.maxZ; cz += 1) {
      for (let cx = range.minX; cx < range.maxX; cx += 1) {
        if (this.blockedCells.has(packOccupancyKey(cx, cz))) {
          return true;
        }
      }
    }
    return false;
  }

  insert(def: StructureDefinition, x: number, z: number, rotationY: number): void {
    const range = computeOccupiedCellRange(def, x, z, rotationY);
    const entry: IndexedStructureRange = { range, def };
    for (let cz = range.minZ; cz < range.maxZ; cz += 1) {
      for (let cx = range.minX; cx < range.maxX; cx += 1) {
        const key = packOccupancyKey(cx, cz);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }
        bucket.push(entry);
      }
    }
  }

  private checkBucketOverlap(
    bucket: readonly IndexedStructureRange[],
    candidateRange: GridCellRange,
    candidateIsWall: boolean,
    candidateId: string
  ): OverlapKind {
    let matchedWallAnchor = false;
    for (let i = 0; i < bucket.length; i += 1) {
      const item = bucket[i];
      const existingRange = item.range;
      const sameCellRange =
        candidateRange.minX === existingRange.minX &&
        candidateRange.maxX === existingRange.maxX &&
        candidateRange.minZ === existingRange.minZ &&
        candidateRange.maxZ === existingRange.maxZ;
      const isWallAnchor = candidateIsWall && isWallDefinition(item.def);
      const isSameStructureAnchor = candidateId === item.def.id;
      if (sameCellRange && (isWallAnchor || isSameStructureAnchor)) {
        matchedWallAnchor = true;
        continue;
      }
      return 'blocked';
    }
    return matchedWallAnchor ? 'existing_anchor' : 'none';
  }

  classifyOverlap(
    def: StructureDefinition,
    x: number,
    z: number,
    rotationY: number
  ): OverlapKind {
    const candidateRange = computeOccupiedCellRange(def, x, z, rotationY);
    const candidateIsWall = isWallDefinition(def);
    let matchedWallAnchor = false;

    for (let cz = candidateRange.minZ; cz < candidateRange.maxZ; cz += 1) {
      for (let cx = candidateRange.minX; cx < candidateRange.maxX; cx += 1) {
        const bucket = this.cells.get(packOccupancyKey(cx, cz));
        if (!bucket) {
          continue;
        }
        const kind = this.checkBucketOverlap(bucket, candidateRange, candidateIsWall, def.id);
        if (kind === 'blocked') {
          return 'blocked';
        }
        if (kind === 'existing_anchor') {
          matchedWallAnchor = true;
        }
      }
    }

    return matchedWallAnchor ? 'existing_anchor' : 'none';
  }
}

function buildCellOccupancyIndex(
  existing: readonly StructureFootprintRef[],
  resolveDefinition: StructureDefinitionResolver,
  blockedRanges: readonly GridCellRange[] = []
): CellOccupancyIndex {
  const index = new CellOccupancyIndex();
  if (blockedRanges.length > 0) {
    index.insertBlockedRanges(blockedRanges);
  }
  for (const item of existing) {
    const def = resolveDefinition(item.structureId);
    if (def) {
      index.insert(def, item.x, item.z, item.rotationY);
    }
  }
  return index;
}

/**
 * Snaps an angle in radians to the nearest 90° increment normalized to [-PI, PI].
 */
export function snapRotation90(rad: number): number {
  if (!Number.isFinite(rad)) {
    return 0;
  }
  const steps = Math.round(rad / QUARTER_TURN);
  return normalizeYaw(steps * QUARTER_TURN);
}

/**
 * Returns the effective grid footprint in cells after applying a 90°-snapped Y rotation.
 */
export function getEffectiveGridFootprint(
  def: StructureDefinition,
  rotationY: number
): StructureGridFootprint {
  const snapped = snapRotation90(rotationY);
  const quarterTurns = Math.round(Math.abs(snapped) / QUARTER_TURN);
  if (quarterTurns % 2 === 1) {
    return {
      widthCells: def.gridFootprint.depthCells,
      depthCells: def.gridFootprint.widthCells,
    };
  }
  return {
    widthCells: def.gridFootprint.widthCells,
    depthCells: def.gridFootprint.depthCells,
  };
}

/**
 * Snaps a single world-space axis coordinate to the 1m grid and clamps it inside map bounds.
 * Odd spans center on checker squares (`floor(v) + 0.5`); even spans center on grid lines (`round(v)`).
 */
export function snapAxisToGrid(
  value: number,
  spanCells: number,
  halfMapCells: number
): number {
  const safeValue = Number.isFinite(value) ? value : 0;
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  const normalized = safeValue / cellSize;
  const snappedCells =
    spanCells % 2 === 1 ? Math.floor(normalized) + 0.5 : Math.round(normalized);

  const halfSpan = spanCells / 2;
  const minCenter = -halfMapCells + halfSpan;
  const maxCenter = halfMapCells - halfSpan;
  const clampedCells = Math.max(minCenter, Math.min(maxCenter, snappedCells));

  return clampedCells * cellSize;
}

/**
 * Snaps a structure world coordinate and rotation to the canonical 1m grid within the map.
 */
export function snapWorldToGrid(
  def: StructureDefinition,
  worldX: number,
  worldZ: number,
  rotationY: number,
  mapSize: number = UV_MAP_CONFIG.size
): SnappedPlacement {
  const snappedRotation = snapRotation90(rotationY);
  const footprint = getEffectiveGridFootprint(def, snappedRotation);
  const halfMapCells = mapSize / (2 * WORLD_GRID_CONFIG.cellSize);

  return {
    x: snapAxisToGrid(worldX, footprint.widthCells, halfMapCells),
    z: snapAxisToGrid(worldZ, footprint.depthCells, halfMapCells),
    rotationY: snappedRotation,
  };
}

/**
 * Computes the half-open integer cell interval occupied by a snapped structure.
 */
export function computeOccupiedCellRange(
  def: StructureDefinition,
  x: number,
  z: number,
  rotationY: number
): GridCellRange {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  const footprint = getEffectiveGridFootprint(def, rotationY);
  const minX = Math.round(x / cellSize - footprint.widthCells / 2);
  const minZ = Math.round(z / cellSize - footprint.depthCells / 2);

  return {
    minX,
    maxX: minX + footprint.widthCells,
    minZ,
    maxZ: minZ + footprint.depthCells,
  };
}

/**
 * Returns true if two half-open grid cell ranges share at least one cell.
 */
export function doCellRangesOverlap(a: GridCellRange, b: GridCellRange): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

/**
 * Returns true if all occupied cells of a structure lie within the map bounds.
 */
export function isPlacementWithinMap(
  def: StructureDefinition,
  x: number,
  z: number,
  rotationY: number,
  mapSize: number = UV_MAP_CONFIG.size
): boolean {
  const halfMapCells = mapSize / (2 * WORLD_GRID_CONFIG.cellSize);
  const range = computeOccupiedCellRange(def, x, z, rotationY);
  return (
    range.minX >= -halfMapCells &&
    range.maxX <= halfMapCells &&
    range.minZ >= -halfMapCells &&
    range.maxZ <= halfMapCells
  );
}

/**
 * Returns true if placing `def` at `(x, z, rotationY)` overlaps any existing structure cell.
 */
export function hasStructureOverlap(
  def: StructureDefinition,
  x: number,
  z: number,
  rotationY: number,
  existing: readonly StructureFootprintRef[],
  resolveDefinition: StructureDefinitionResolver = getStructureDefinition
): boolean {
  const candidateRange = computeOccupiedCellRange(def, x, z, rotationY);

  for (const item of existing) {
    const existingDef = resolveDefinition(item.structureId);
    if (!existingDef) {
      continue;
    }
    const existingRange = computeOccupiedCellRange(
      existingDef,
      item.x,
      item.z,
      item.rotationY
    );
    if (doCellRangesOverlap(candidateRange, existingRange)) {
      return true;
    }
  }

  return false;
}

type OverlapKind = 'none' | 'existing_anchor' | 'blocked';

function isWallDefinition(def: StructureDefinition | undefined): boolean {
  return Boolean(def?.wallConnection?.actsAsWall && def.wallConnection.enabled !== false);
}

function classifyPlacementOverlap(
  def: StructureDefinition,
  x: number,
  z: number,
  rotationY: number,
  existing: readonly StructureFootprintRef[],
  resolveDefinition: StructureDefinitionResolver
): OverlapKind {
  const candidateRange = computeOccupiedCellRange(def, x, z, rotationY);
  const candidateIsWall = isWallDefinition(def);
  let matchedWallAnchor = false;

  for (const item of existing) {
    const existingDef = resolveDefinition(item.structureId);
    if (!existingDef) {
      continue;
    }
    const existingRange = computeOccupiedCellRange(
      existingDef,
      item.x,
      item.z,
      item.rotationY
    );
    if (!doCellRangesOverlap(candidateRange, existingRange)) {
      continue;
    }
    const sameCellRange =
      candidateRange.minX === existingRange.minX &&
      candidateRange.maxX === existingRange.maxX &&
      candidateRange.minZ === existingRange.minZ &&
      candidateRange.maxZ === existingRange.maxZ;
    const isWallAnchor = candidateIsWall && isWallDefinition(existingDef);
    const isSameStructureAnchor = def.id === existingDef.id;
    if (sameCellRange && (isWallAnchor || isSameStructureAnchor)) {
      matchedWallAnchor = true;
      continue;
    }
    return 'blocked';
  }

  return matchedWallAnchor ? 'existing_anchor' : 'none';
}

function overlapsBlockedCellRanges(
  candidateRange: GridCellRange,
  blockedRanges: readonly GridCellRange[]
): boolean {
  for (const range of blockedRanges) {
    if (doCellRangesOverlap(candidateRange, range)) {
      return true;
    }
  }
  return false;
}

/**
 * Snaps and validates a single structure placement candidate.
 */
export function evaluateSinglePlacement(
  def: StructureDefinition,
  worldX: number,
  worldZ: number,
  rotationY: number,
  existing: readonly StructureFootprintRef[],
  mapSize: number = UV_MAP_CONFIG.size,
  resolveDefinition: StructureDefinitionResolver = getStructureDefinition,
  blockedRanges: readonly GridCellRange[] = []
): EvaluatedPlacement {
  const snapped = snapWorldToGrid(def, worldX, worldZ, rotationY, mapSize);
  const inBounds = isPlacementWithinMap(def, snapped.x, snapped.z, snapped.rotationY, mapSize);
  const blockedByMap =
    inBounds &&
    blockedRanges.length > 0 &&
    overlapsBlockedCellRanges(
      computeOccupiedCellRange(def, snapped.x, snapped.z, snapped.rotationY),
      blockedRanges
    );
  const overlapKind =
    !inBounds || blockedByMap
      ? 'blocked'
      : classifyPlacementOverlap(
          def,
          snapped.x,
          snapped.z,
          snapped.rotationY,
          existing,
          resolveDefinition
        );
  const status: PlacementEvaluationStatus =
    overlapKind === 'none' ? 'valid' : overlapKind;

  return {
    structureId: def.id,
    x: snapped.x,
    z: snapped.z,
    rotationY: snapped.rotationY,
    isValid: status === 'valid',
    status,
  };
}

interface LineStep {
  x: number;
  z: number;
  rotationY: number;
}

function appendAxisSteps(
  steps: LineStep[],
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number,
  rotationY: number,
  maxSteps: number,
  skipFirst: boolean,
  skipLast = false
): void {
  const cellSize = WORLD_GRID_CONFIG.cellSize;
  const dx = Math.round((targetX - startX) / cellSize);
  const dz = Math.round((targetZ - startZ) / cellSize);
  const stepCount = Math.max(Math.abs(dx), Math.abs(dz));
  const stepX = dx === 0 ? 0 : Math.sign(dx) * cellSize;
  const stepZ = dz === 0 ? 0 : Math.sign(dz) * cellSize;
  const startIndex = skipFirst ? 1 : 0;
  const endIndex = skipLast ? stepCount - 1 : stepCount;

  for (let i = startIndex; i <= endIndex && steps.length < maxSteps; i += 1) {
    steps.push({
      x: startX + stepX * i,
      z: startZ + stepZ * i,
      rotationY,
    });
  }
}

function appendWallBoxSteps(
  steps: LineStep[],
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  maxSteps: number
): void {
  appendAxisSteps(steps, startX, startZ, endX, startZ, 0, maxSteps, false, false);
  appendAxisSteps(steps, endX, startZ, endX, endZ, QUARTER_TURN, maxSteps, true, false);
  appendAxisSteps(steps, endX, endZ, startX, endZ, 0, maxSteps, true, false);
  appendAxisSteps(steps, startX, endZ, startX, startZ, QUARTER_TURN, maxSteps, true, true);
}

/**
 * Generates an Age of Empires-style orthogonal straight, L-shaped, or rectangular box
 * wall run between two world coordinates, auto-orienting each segment along its run axis.
 * Existing wall cells along the path are marked `'existing_anchor'` so drags connect cleanly.
 */
export function computeWallLinePlacements(
  def: StructureDefinition,
  startWorld: { x: number; z: number },
  endWorld: { x: number; z: number },
  defaultRotationY: number,
  existing: readonly StructureFootprintRef[],
  mapSize: number = UV_MAP_CONFIG.size,
  resolveDefinition: StructureDefinitionResolver = getStructureDefinition,
  dragMode: WallDragMode = 'line',
  blockedRanges: readonly GridCellRange[] = []
): EvaluatedPlacement[] {
  const start = snapWorldToGrid(def, startWorld.x, startWorld.z, defaultRotationY, mapSize);
  const end = snapWorldToGrid(def, endWorld.x, endWorld.z, defaultRotationY, mapSize);
  const dx = end.x - start.x;
  const dz = end.z - start.z;

  if (Math.abs(dx) < 0.001 && Math.abs(dz) < 0.001) {
    return [
      evaluateSinglePlacement(
        def,
        startWorld.x,
        startWorld.z,
        defaultRotationY,
        existing,
        mapSize,
        resolveDefinition,
        blockedRanges
      ),
    ];
  }

  const maxSteps = WORLD_GRID_CONFIG.maxBuildBatchSize;
  const rawSteps: LineStep[] = [];
  const hasBothAxes = Math.abs(dx) >= 0.001 && Math.abs(dz) >= 0.001;
  const xPrimary = Math.abs(dx) >= Math.abs(dz);

  if (dragMode === 'box' && hasBothAxes) {
    appendWallBoxSteps(rawSteps, start.x, start.z, end.x, end.z, maxSteps);
  } else if (xPrimary) {
    appendAxisSteps(rawSteps, start.x, start.z, end.x, start.z, 0, maxSteps, false);
    if (Math.abs(dz) >= 0.001) {
      appendAxisSteps(rawSteps, end.x, start.z, end.x, end.z, QUARTER_TURN, maxSteps, true);
    }
  } else {
    appendAxisSteps(rawSteps, start.x, start.z, start.x, end.z, QUARTER_TURN, maxSteps, false);
    if (Math.abs(dx) >= 0.001) {
      appendAxisSteps(rawSteps, start.x, end.z, end.x, end.z, 0, maxSteps, true);
    }
  }

  const occupancyIndex = buildCellOccupancyIndex(existing, resolveDefinition, blockedRanges);
  const results: EvaluatedPlacement[] = [];

  for (const step of rawSteps) {
    const inBounds = isPlacementWithinMap(def, step.x, step.z, step.rotationY, mapSize);
    const blockedByMap =
      inBounds &&
      blockedRanges.length > 0 &&
      occupancyIndex.isRangeBlockedByMap(
        computeOccupiedCellRange(def, step.x, step.z, step.rotationY)
      );
    const overlapKind =
      !inBounds || blockedByMap
        ? 'blocked'
        : occupancyIndex.classifyOverlap(def, step.x, step.z, step.rotationY);
    const status: PlacementEvaluationStatus =
      overlapKind === 'none' ? 'valid' : overlapKind;
    const isValid = status === 'valid';

    results.push({
      structureId: def.id,
      x: step.x,
      z: step.z,
      rotationY: step.rotationY,
      isValid,
      status,
    });

    if (isValid) {
      occupancyIndex.insert(def, step.x, step.z, step.rotationY);
    }
  }

  return results;
}

/**
 * Validates and snaps a batch of candidate placements against existing structures,
 * blocked map ranges, and earlier accepted items in the same batch.
 */
export function applyValidatedPlacements(
  placements: readonly StructurePlacementInput[],
  existing: readonly StructureFootprintRef[],
  resolveDefinition: StructureDefinitionResolver = getStructureDefinition,
  mapSize: number = UV_MAP_CONFIG.size,
  blockedRanges: readonly GridCellRange[] = [],
  resolveExistingDefinition: StructureDefinitionResolver = resolveDefinition
): ApplyValidatedPlacementsResult {
  const occupancyIndex = buildCellOccupancyIndex(
    existing,
    resolveExistingDefinition,
    blockedRanges
  );
  const accepted: ValidatedPlacement[] = [];
  const rejected: RejectedPlacement[] = [];

  for (const item of placements) {
    const def = resolveDefinition(item.structureId);
    if (!def) {
      rejected.push({ structureId: item.structureId, reason: 'unknown_structure' });
      continue;
    }

    const snapped = snapWorldToGrid(def, item.x, item.z, item.rotationY, mapSize);
    if (!isPlacementWithinMap(def, snapped.x, snapped.z, snapped.rotationY, mapSize)) {
      rejected.push({ structureId: def.id, reason: 'out_of_bounds' });
      continue;
    }

    if (
      blockedRanges.length > 0 &&
      occupancyIndex.isRangeBlockedByMap(
        computeOccupiedCellRange(def, snapped.x, snapped.z, snapped.rotationY)
      )
    ) {
      rejected.push({ structureId: def.id, reason: 'blocked_by_map' });
      continue;
    }

    if (occupancyIndex.classifyOverlap(def, snapped.x, snapped.z, snapped.rotationY) !== 'none') {
      rejected.push({ structureId: def.id, reason: 'overlap' });
      continue;
    }

    const validated: ValidatedPlacement = {
      structureId: def.id,
      x: snapped.x,
      z: snapped.z,
      rotationY: snapped.rotationY,
    };
    accepted.push(validated);
    occupancyIndex.insert(def, validated.x, validated.z, validated.rotationY);
  }

  return { accepted, rejected };
}

/**
 * Validates and clamps an untrusted client `cmd:build:place` batch payload.
 */
export function sanitizePlaceStructuresPayload(raw: unknown): PlaceStructuresPayload {
  if (typeof raw !== 'object' || raw === null) {
    return { placements: [] };
  }

  const record = raw as { placements?: unknown };
  if (!Array.isArray(record.placements)) {
    return { placements: [] };
  }

  const placements: StructurePlacementInput[] = [];
  const limit = Math.min(record.placements.length, WORLD_GRID_CONFIG.maxBuildBatchSize);

  for (let i = 0; i < limit; i += 1) {
    const entry = record.placements[i];
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const item = entry as Partial<Record<keyof StructurePlacementInput, unknown>>;
    if (
      typeof item.structureId !== 'string' ||
      item.structureId.trim().length === 0 ||
      typeof item.x !== 'number' ||
      !Number.isFinite(item.x) ||
      typeof item.z !== 'number' ||
      !Number.isFinite(item.z) ||
      typeof item.rotationY !== 'number' ||
      !Number.isFinite(item.rotationY)
    ) {
      continue;
    }

    placements.push({
      structureId: item.structureId.trim(),
      x: item.x,
      z: item.z,
      rotationY: normalizeYaw(item.rotationY),
    });
  }

  return { placements };
}

/**
 * Validates an untrusted client `cmd:build:remove` payload.
 */
export function sanitizeRemoveStructurePayload(raw: unknown): RemoveStructurePayload | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }

  const record = raw as { structureId?: unknown };
  if (typeof record.structureId !== 'string') {
    return null;
  }

  const structureId = record.structureId.trim();
  return structureId.length > 0 ? { structureId } : null;
}

function sanitizeStructureIdList(raw: unknown): string[] {
  if (typeof raw !== 'object' || raw === null) {
    return [];
  }
  const record = raw as { structureIds?: unknown };
  if (!Array.isArray(record.structureIds)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  const limit = Math.min(record.structureIds.length, WORLD_GRID_CONFIG.maxBuildBatchSize);
  for (let i = 0; i < limit; i += 1) {
    const entry = record.structureIds[i];
    if (typeof entry !== 'string') {
      continue;
    }
    const id = entry.trim();
    if (id.length > 0 && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * Validates an untrusted client `cmd:build:remove_batch` payload.
 */
export function sanitizeRemoveStructuresBatchPayload(
  raw: unknown
): RemoveStructuresBatchPayload {
  return { structureIds: sanitizeStructureIdList(raw) };
}

/**
 * Validates an untrusted client `cmd:build:upgrade` payload.
 */
export function sanitizeUpgradeStructuresPayload(raw: unknown): UpgradeStructuresPayload {
  return { structureIds: sanitizeStructureIdList(raw) };
}
