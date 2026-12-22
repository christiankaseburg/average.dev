import {
  doesSegmentHitStructures,
  getArenaWallInset,
  type PlacedStructureSnapshot,
} from '@average.dev/barrowfolk-shared';
import { OTS_CAMERA_PARAMS } from './perspectiveConfig';

export interface CameraPose {
  pos: [number, number, number];
  lookAt: [number, number, number];
}

export interface OrbitCameraInput {
  px: number;
  py: number;
  pz: number;
  yaw: number;
  distance: number;
  pitch: number;
  focusHeight?: number;
}

export interface OtsCameraInput {
  px: number;
  py: number;
  pz: number;
  yaw: number;
  pitch: number;
  distance: number;
  shoulderSide: 1 | -1;
  arenaSize: number;
  structures?: readonly PlacedStructureSnapshot[];
}

export interface OtsCameraPose extends CameraPose {
  clampedDistance: number;
}

const DEFAULT_FOCUS_HEIGHT = 0.6;
const ARENA_CAMERA_MARGIN = 0.35;
const STRUCTURE_CAMERA_PAD = 0.25;
const PULLBACK_BINARY_STEPS = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computeBoundRatio(
  origin: number,
  target: number,
  bound: number
): number {
  const delta = target - origin;
  if (Math.abs(delta) < 1e-6) return 1;
  if (target > bound) return clamp((bound - origin) / delta, 0, 1);
  if (target < -bound) return clamp((-bound - origin) / delta, 0, 1);
  return 1;
}

function resolveStructurePullbackT(
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  camY: number,
  structures: readonly PlacedStructureSnapshot[]
): number {
  if (structures.length === 0) return 1;
  const hit = doesSegmentHitStructures(
    startX,
    startZ,
    endX,
    endZ,
    camY,
    structures,
    STRUCTURE_CAMERA_PAD
  );
  if (!hit) return 1;

  let low = 0;
  let high = 1;
  for (let i = 0; i < PULLBACK_BINARY_STEPS; i += 1) {
    const mid = (low + high) * 0.5;
    const midX = startX + (endX - startX) * mid;
    const midZ = startZ + (endZ - startZ) * mid;
    const midHit = doesSegmentHitStructures(
      startX,
      startZ,
      midX,
      midZ,
      camY,
      structures,
      STRUCTURE_CAMERA_PAD
    );
    if (midHit) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return low;
}

export function computeOrbitCameraPose({
  px,
  py,
  pz,
  yaw,
  distance,
  pitch,
  focusHeight = DEFAULT_FOCUS_HEIGHT,
}: OrbitCameraInput): CameraPose {
  const horiz = distance * Math.cos(pitch);
  const vert = distance * Math.sin(pitch);

  return {
    pos: [px + Math.sin(yaw) * horiz, py + focusHeight + vert, pz + Math.cos(yaw) * horiz],
    lookAt: [px, py + focusHeight, pz],
  };
}

/**
 * Computes a third-person over-the-shoulder camera pose matching Barrowfolk's
 * yaw convention (at yaw = 0 camera looks along -Z with +X to the right).
 */
export function computeOtsCameraPose({
  px,
  py,
  pz,
  yaw,
  pitch,
  distance,
  shoulderSide,
  arenaSize,
  structures = [],
}: OtsCameraInput): OtsCameraPose {
  const safePitch = clamp(
    pitch,
    OTS_CAMERA_PARAMS.minPitchRad,
    OTS_CAMERA_PARAMS.maxPitchRad
  );
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const shoulderOffset = OTS_CAMERA_PARAMS.shoulderOffset * shoulderSide;
  const anchorX = px + rightX * shoulderOffset;
  const anchorY = py + OTS_CAMERA_PARAMS.shoulderHeight;
  const anchorZ = pz + rightZ * shoulderOffset;

  const horizBack = Math.cos(safePitch) * distance;
  const vertUp = Math.sin(safePitch) * distance;
  const desiredCamX = anchorX - fwdX * horizBack;
  const desiredCamY = Math.max(py + OTS_CAMERA_PARAMS.minCameraY, anchorY + vertUp);
  const desiredCamZ = anchorZ - fwdZ * horizBack;

  const bound = Math.max(1, arenaSize / 2 - getArenaWallInset(arenaSize) - ARENA_CAMERA_MARGIN);
  const boundRatioX = computeBoundRatio(anchorX, desiredCamX, bound);
  const boundRatioZ = computeBoundRatio(anchorZ, desiredCamZ, bound);
  const structureRatio = resolveStructurePullbackT(
    px,
    pz,
    desiredCamX,
    desiredCamZ,
    desiredCamY,
    structures
  );
  const minRatio = distance > 0 ? Math.min(1, OTS_CAMERA_PARAMS.minDistance / distance) : 1;
  const maxBoundRatio = Math.min(boundRatioX, boundRatioZ);
  const structureClampedRatio = clamp(structureRatio, minRatio, 1);
  const appliedRatio = Math.min(structureClampedRatio, maxBoundRatio);

  const camX = clamp(
    anchorX + (desiredCamX - anchorX) * appliedRatio,
    -bound,
    bound
  );
  const camY = Math.max(
    py + OTS_CAMERA_PARAMS.minCameraY,
    anchorY + (desiredCamY - anchorY) * appliedRatio
  );
  const camZ = clamp(
    anchorZ + (desiredCamZ - anchorZ) * appliedRatio,
    -bound,
    bound
  );

  const lookDist = OTS_CAMERA_PARAMS.lookAheadDistance;
  const lookX = anchorX + fwdX * Math.cos(safePitch) * lookDist;
  const lookY = anchorY - Math.sin(safePitch) * lookDist;
  const lookZ = anchorZ + fwdZ * Math.cos(safePitch) * lookDist;

  return {
    pos: [camX, camY, camZ],
    lookAt: [lookX, lookY, lookZ],
    clampedDistance: distance * appliedRatio,
  };
}
