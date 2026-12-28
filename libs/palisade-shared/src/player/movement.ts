import { UV_MAP_CONFIG, normalizeYaw } from '../world';
import { PLAYER_MOVEMENT_CONFIG } from './constants';
import type { PlayerAction, PlayerInputPayload } from './types';

export interface MovablePlayerState {
  x: number;
  z: number;
  rotationY: number;
  vx: number;
  vz: number;
  action: PlayerAction;
}

export const EMPTY_PLAYER_INPUT: Readonly<PlayerInputPayload> = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  cameraYaw: 0,
};

/**
 * Validates and normalizes an untrusted client movement input payload.
 */
export function sanitizePlayerInput(raw: unknown): PlayerInputPayload {
  if (typeof raw !== 'object' || raw === null) {
    return { ...EMPTY_PLAYER_INPUT };
  }

  const record = raw as Partial<Record<keyof PlayerInputPayload, unknown>>;
  const sanitized: PlayerInputPayload = {
    forward: Boolean(record.forward),
    backward: Boolean(record.backward),
    left: Boolean(record.left),
    right: Boolean(record.right),
    cameraYaw:
      typeof record.cameraYaw === 'number' && Number.isFinite(record.cameraYaw)
        ? normalizeYaw(record.cameraYaw)
        : 0,
  };

  if (typeof record.aimRotationY === 'number' && Number.isFinite(record.aimRotationY)) {
    sanitized.aimRotationY = normalizeYaw(record.aimRotationY);
  }

  if (typeof record.aimYaw === 'number' && Number.isFinite(record.aimYaw)) {
    sanitized.aimYaw = normalizeYaw(record.aimYaw);
  }

  if (typeof record.aimPitch === 'number' && Number.isFinite(record.aimPitch)) {
    sanitized.aimPitch = Math.max(-0.6, Math.min(0.9, record.aimPitch));
  }

  if (typeof record.seq === 'number' && Number.isFinite(record.seq) && record.seq >= 0) {
    sanitized.seq = Math.floor(record.seq);
  }

  return sanitized;
}

/**
 * Maximum absolute X/Z coordinate a player box center can occupy without overhanging the map edge.
 */
export function getMapMovementHalfBound(): number {
  return Math.max(0, UV_MAP_CONFIG.size / 2 - PLAYER_MOVEMENT_CONFIG.halfExtent);
}

/**
 * Clamps player X/Z coordinates to stay inside the UV editor map boundaries.
 */
export function clampPlayerToMap(x: number, z: number): { x: number; z: number } {
  const halfBound = getMapMovementHalfBound();
  return {
    x: Math.max(-halfBound, Math.min(halfBound, x)),
    z: Math.max(-halfBound, Math.min(halfBound, z)),
  };
}

/**
 * Converts WASD input flags into a normalized world-space movement direction
 * relative to the active camera horizontal yaw.
 */
export function computeCameraRelativeDirection(input: PlayerInputPayload): {
  dx: number;
  dz: number;
  isMoving: boolean;
} {
  const forwardAxis = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const strafeAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  if (forwardAxis === 0 && strafeAxis === 0) {
    return { dx: 0, dz: 0, isMoving: false };
  }

  const yaw = Number.isFinite(input.cameraYaw) ? input.cameraYaw : 0;
  const rawX = strafeAxis * Math.cos(yaw) - forwardAxis * Math.sin(yaw);
  const rawZ = -strafeAxis * Math.sin(yaw) - forwardAxis * Math.cos(yaw);
  const length = Math.hypot(rawX, rawZ);

  if (length === 0) {
    return { dx: 0, dz: 0, isMoving: false };
  }

  return {
    dx: rawX / length,
    dz: rawZ / length,
    isMoving: true,
  };
}

export interface StepPlayerMovementOptions {
  /** Multiplier applied to base moveSpeed (clamped to 0..1.5, default 1). */
  moveSpeedMultiplier?: number;
}

/**
 * Advances a player entity's horizontal position, velocity, facing yaw, and action
 * for a single simulation step.
 */
export function stepPlayerMovement(
  entity: MovablePlayerState,
  input: PlayerInputPayload,
  dtSeconds: number,
  options: StepPlayerMovementOptions = {}
): void {
  if (dtSeconds <= 0 || !Number.isFinite(dtSeconds)) {
    return;
  }

  const hasAimRotation =
    typeof input.aimRotationY === 'number' && Number.isFinite(input.aimRotationY);
  if (hasAimRotation) {
    entity.rotationY = normalizeYaw(input.aimRotationY as number);
  }

  const { dx, dz, isMoving } = computeCameraRelativeDirection(input);
  if (!isMoving) {
    entity.vx = 0;
    entity.vz = 0;
    entity.action = 'idle';
    return;
  }

  const rawMultiplier = options.moveSpeedMultiplier;
  const speedMultiplier =
    typeof rawMultiplier === 'number' && Number.isFinite(rawMultiplier)
      ? Math.max(0, Math.min(1.5, rawMultiplier))
      : 1;
  const effectiveSpeed = PLAYER_MOVEMENT_CONFIG.moveSpeed * speedMultiplier;

  entity.vx = dx * effectiveSpeed;
  entity.vz = dz * effectiveSpeed;
  entity.action = 'move';
  if (!hasAimRotation) {
    entity.rotationY = Math.atan2(dx, dz);
  }

  const clamped = clampPlayerToMap(
    entity.x + entity.vx * dtSeconds,
    entity.z + entity.vz * dtSeconds
  );
  entity.x = clamped.x;
  entity.z = clamped.z;
}
