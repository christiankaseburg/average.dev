import {
  doesStructureOverlapAnyCircle,
  type BlockingCircle,
} from './buildableCollision';
import { getBuildableDefinition } from './buildableRegistry';
import { BUILDER_CONSTANTS } from './constants';
import type {
  BuildableDefinition,
  PlacedStructureSnapshot,
} from './types';

export interface WorldPoint2D {
  x: number;
  z: number;
}

export interface WorldConnector extends WorldPoint2D {
  structureId: string;
  structureRotationY: number;
  connectorIndex: number;
  outwardYaw: number;
}

export type PlacementSnapKind = 'chain' | 'grid' | 'free';

export interface BuilderPlacementOptions {
  gridSize: number | null;
  chainSnapEnabled: boolean;
  ignoreStructureId?: string;
  blockingCircles?: readonly BlockingCircle[];
}

export interface BuilderPlacementResult {
  x: number;
  z: number;
  rotationY: number;
  snapKind: PlacementSnapKind;
  snappedPoints: WorldPoint2D[];
  isValid: boolean;
}

const ENDPOINT_POST_TRIM_M = 0.36;
const OVERLAP_MARGIN_M = 0.04;

export function normalizeBuilderAngle(rad: number): number {
  return Math.atan2(Math.sin(rad), Math.cos(rad));
}

export function rotateLocalXZ(
  localX: number,
  localZ: number,
  rotationY: number
): WorldPoint2D {
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  return {
    x: localX * cos + localZ * sin,
    z: -localX * sin + localZ * cos,
  };
}

export function dedupeWorldPoints(
  points: readonly WorldPoint2D[],
  tolerance = 0.1
): WorldPoint2D[] {
  const tolSq = tolerance * tolerance;
  const unique: WorldPoint2D[] = [];
  for (const pt of points) {
    const exists = unique.some((existing) => {
      const dx = existing.x - pt.x;
      const dz = existing.z - pt.z;
      return dx * dx + dz * dz <= tolSq;
    });
    if (!exists) {
      unique.push({ x: pt.x, z: pt.z });
    }
  }
  return unique;
}

export function getWorldConnectors(
  definition: BuildableDefinition,
  x: number,
  z: number,
  rotationY: number,
  structureId = ''
): WorldConnector[] {
  const connectors = definition.snapping.connectors;
  if (!connectors || connectors.length === 0) return [];

  return connectors.map((connector, connectorIndex) => {
    const [lx, , lz] = connector.localOffset;
    const rotated = rotateLocalXZ(lx, lz, rotationY);
    const outwardYaw = Math.atan2(-rotated.z, rotated.x);
    return {
      structureId,
      structureRotationY: rotationY,
      connectorIndex,
      outwardYaw,
      x: x + rotated.x,
      z: z + rotated.z,
    };
  });
}

export function collectOpenConnectors(
  structures: readonly PlacedStructureSnapshot[],
  ignoreStructureId?: string
): WorldConnector[] {
  const result: WorldConnector[] = [];
  for (const structure of structures) {
    if (ignoreStructureId && structure.id === ignoreStructureId) continue;
    const def = getBuildableDefinition(structure.buildableId);
    if (!def) continue;
    result.push(
      ...getWorldConnectors(def, structure.x, structure.z, structure.rotationY, structure.id)
    );
  }
  return result;
}

function getEffectiveHalfExtents(
  definition: BuildableDefinition,
  trimEnds: boolean
): { halfW: number; halfD: number } {
  const rawHalfW = definition.footprint.width / 2;
  const rawHalfD = definition.footprint.depth / 2;
  const hasChainConnectors = Boolean(definition.snapping.connectors?.length);
  const trim = trimEnds && hasChainConnectors ? Math.min(ENDPOINT_POST_TRIM_M, rawHalfW * 0.45) : 0;
  return {
    halfW: Math.max(0.05, rawHalfW - trim - OVERLAP_MARGIN_M),
    halfD: Math.max(0.05, rawHalfD - OVERLAP_MARGIN_M),
  };
}

function getObbAxes(rotationY: number): [WorldPoint2D, WorldPoint2D] {
  return [
    rotateLocalXZ(1, 0, rotationY),
    rotateLocalXZ(0, 1, rotationY),
  ];
}

function obbOverlap2D(
  ax: number,
  az: number,
  aRot: number,
  aHalfW: number,
  aHalfD: number,
  bx: number,
  bz: number,
  bRot: number,
  bHalfW: number,
  bHalfD: number
): boolean {
  const deltaX = bx - ax;
  const deltaZ = bz - az;
  const [a0, a1] = getObbAxes(aRot);
  const [b0, b1] = getObbAxes(bRot);
  const axes = [a0, a1, b0, b1];

  for (const axis of axes) {
    const dist = Math.abs(deltaX * axis.x + deltaZ * axis.z);
    const projA =
      aHalfW * Math.abs(a0.x * axis.x + a0.z * axis.z) +
      aHalfD * Math.abs(a1.x * axis.x + a1.z * axis.z);
    const projB =
      bHalfW * Math.abs(b0.x * axis.x + b0.z * axis.z) +
      bHalfD * Math.abs(b1.x * axis.x + b1.z * axis.z);
    if (dist >= projA + projB) {
      return false;
    }
  }
  return true;
}

export function isPlacementWithinArena(
  definition: BuildableDefinition,
  x: number,
  z: number,
  rotationY: number,
  arenaSize: number
): boolean {
  const halfArena = arenaSize / 2;
  const halfW = definition.footprint.width / 2;
  const halfD = definition.footprint.depth / 2;
  const cos = Math.abs(Math.cos(rotationY));
  const sin = Math.abs(Math.sin(rotationY));
  const extentX = halfW * cos + halfD * sin;
  const extentZ = halfW * sin + halfD * cos;

  return (
    Math.abs(x) + extentX <= halfArena &&
    Math.abs(z) + extentZ <= halfArena
  );
}

export function clampPlacementToArena(
  definition: BuildableDefinition,
  x: number,
  z: number,
  rotationY: number,
  arenaSize: number
): WorldPoint2D {
  const halfArena = arenaSize / 2;
  const halfW = definition.footprint.width / 2;
  const halfD = definition.footprint.depth / 2;
  const cos = Math.abs(Math.cos(rotationY));
  const sin = Math.abs(Math.sin(rotationY));
  const extentX = halfW * cos + halfD * sin;
  const extentZ = halfW * sin + halfD * cos;
  const maxX = Math.max(0, halfArena - extentX);
  const maxZ = Math.max(0, halfArena - extentZ);

  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    z: Math.max(-maxZ, Math.min(maxZ, z)),
  };
}

export function hasStructureOverlap(
  definition: BuildableDefinition,
  x: number,
  z: number,
  rotationY: number,
  existingStructures: readonly PlacedStructureSnapshot[],
  ignoreStructureId?: string
): boolean {
  const candidateHasConnectors = Boolean(definition.snapping.connectors?.length);
  const candidateExtents = getEffectiveHalfExtents(definition, candidateHasConnectors);

  for (const existing of existingStructures) {
    if (ignoreStructureId && existing.id === ignoreStructureId) continue;
    const existingDef = getBuildableDefinition(existing.buildableId);
    if (!existingDef) continue;

    const existingHasConnectors = Boolean(existingDef.snapping.connectors?.length);
    const existingExtents = getEffectiveHalfExtents(
      existingDef,
      candidateHasConnectors && existingHasConnectors
    );

    if (
      obbOverlap2D(
        x,
        z,
        rotationY,
        candidateExtents.halfW,
        candidateExtents.halfD,
        existing.x,
        existing.z,
        existing.rotationY,
        existingExtents.halfW,
        existingExtents.halfD
      )
    ) {
      return true;
    }
  }

  return false;
}

function snapAngleToAllowed(
  desiredYaw: number,
  baseYaw: number,
  allowedAnglesDeg: readonly number[]
): number {
  let bestYaw = desiredYaw;
  let smallestDiff = Infinity;

  for (const deg of allowedAnglesDeg) {
    const candidate = normalizeBuilderAngle(baseYaw + (deg * Math.PI) / 180);
    const diff = Math.abs(normalizeBuilderAngle(desiredYaw - candidate));
    if (diff < smallestDiff) {
      smallestDiff = diff;
      bestYaw = candidate;
    }
  }
  return bestYaw;
}

function findNearestAnchorConnector(
  connectors: readonly WorldConnector[],
  cursorX: number,
  cursorZ: number,
  maxRadius: number
): WorldConnector | null {
  let best: WorldConnector | null = null;
  let bestDist = maxRadius;

  for (const conn of connectors) {
    const dist = Math.hypot(cursorX - conn.x, cursorZ - conn.z);
    if (dist <= bestDist) {
      bestDist = dist;
      best = conn;
    }
  }
  return best;
}

function tryChainSnap(
  definition: BuildableDefinition,
  cursorX: number,
  cursorZ: number,
  manualRotationY: number,
  existingStructures: readonly PlacedStructureSnapshot[],
  ignoreStructureId?: string
): {
  x: number;
  z: number;
  rotationY: number;
  snappedPoints: WorldPoint2D[];
} | null {
  const connectors = definition.snapping.connectors;
  if (!connectors || connectors.length < 2) return null;

  const openConnectors = collectOpenConnectors(existingStructures, ignoreStructureId);
  const anchor = findNearestAnchorConnector(
    openConnectors,
    cursorX,
    cursorZ,
    BUILDER_CONSTANTS.FENCE_SNAP_RADIUS
  );
  if (!anchor) return null;

  const halfSpan = Math.hypot(
    connectors[0].localOffset[0],
    connectors[0].localOffset[2]
  );
  const dx = cursorX - anchor.x;
  const dz = cursorZ - anchor.z;
  const distFromAnchor = Math.hypot(dx, dz);

  const rawYaw =
    distFromAnchor > 0.12
      ? Math.atan2(-dz, dx)
      : anchor.outwardYaw;

  const allowedDeg = definition.snapping.chainAnglesDeg ?? [0, 45, 90, 135, 180, -45, -90, -135];
  const snappedYaw = snapAngleToAllowed(rawYaw, anchor.outwardYaw, allowedDeg);
  const dir = rotateLocalXZ(1, 0, snappedYaw);

  const centerX = anchor.x + dir.x * halfSpan;
  const centerZ = anchor.z + dir.z * halfSpan;
  const snappedPoints: WorldPoint2D[] = [{ x: anchor.x, z: anchor.z }];

  const farX = anchor.x + dir.x * (halfSpan * 2);
  const farZ = anchor.z + dir.z * (halfSpan * 2);
  for (const other of openConnectors) {
    if (
      other.structureId === anchor.structureId &&
      other.connectorIndex === anchor.connectorIndex
    ) {
      continue;
    }
    if (Math.hypot(farX - other.x, farZ - other.z) <= BUILDER_CONSTANTS.LOOP_CLOSE_SNAP_RADIUS) {
      snappedPoints.push({ x: other.x, z: other.z });
      break;
    }
  }

  return {
    x: Number(centerX.toFixed(3)),
    z: Number(centerZ.toFixed(3)),
    rotationY: Number(normalizeBuilderAngle(snappedYaw).toFixed(4)),
    snappedPoints,
  };
}

export function computeBuilderPlacement(
  definition: BuildableDefinition,
  cursorX: number,
  cursorZ: number,
  manualRotationY: number,
  existingStructures: readonly PlacedStructureSnapshot[],
  arenaSize: number,
  options: BuilderPlacementOptions
): BuilderPlacementResult {
  const rotation = normalizeBuilderAngle(manualRotationY);

  if (options.chainSnapEnabled && definition.snapping.defaultMode === 'chain') {
    const chain = tryChainSnap(
      definition,
      cursorX,
      cursorZ,
      rotation,
      existingStructures,
      options.ignoreStructureId
    );
    if (chain) {
      const inBounds = isPlacementWithinArena(
        definition,
        chain.x,
        chain.z,
        chain.rotationY,
        arenaSize
      );
      const overlaps = hasStructureOverlap(
        definition,
        chain.x,
        chain.z,
        chain.rotationY,
        existingStructures,
        options.ignoreStructureId
      );
      const blocksActor = doesStructureOverlapAnyCircle(
        definition,
        chain.x,
        chain.z,
        chain.rotationY,
        options.blockingCircles ?? []
      );
      return {
        x: chain.x,
        z: chain.z,
        rotationY: chain.rotationY,
        snapKind: 'chain',
        snappedPoints: chain.snappedPoints,
        isValid: inBounds && !overlaps && !blocksActor,
      };
    }
  }

  const gridSize = options.gridSize;
  const useGrid = typeof gridSize === 'number' && gridSize > 0;
  const targetX = useGrid ? Math.round(cursorX / gridSize) * gridSize : cursorX;
  const targetZ = useGrid ? Math.round(cursorZ / gridSize) * gridSize : cursorZ;
  const clamped = clampPlacementToArena(definition, targetX, targetZ, rotation, arenaSize);
  const roundedX = Number(clamped.x.toFixed(3));
  const roundedZ = Number(clamped.z.toFixed(3));

  const overlaps = hasStructureOverlap(
    definition,
    roundedX,
    roundedZ,
    rotation,
    existingStructures,
    options.ignoreStructureId
  );
  const blocksActor = doesStructureOverlapAnyCircle(
    definition,
    roundedX,
    roundedZ,
    rotation,
    options.blockingCircles ?? []
  );

  return {
    x: roundedX,
    z: roundedZ,
    rotationY: Number(rotation.toFixed(4)),
    snapKind: useGrid ? 'grid' : 'free',
    snappedPoints: [],
    isValid: !overlaps && !blocksActor,
  };
}
