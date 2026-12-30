import {
  resolvePositionAgainstColliders,
  stepSweptCircleMovement,
  type CircleCollider2D,
  type SpatialBoxGrid,
  type SpatialCircleGrid,
  type WorldBox,
} from '../collision';
import { UV_MAP_CONFIG, normalizeYaw } from '../world';
import {
  PLAYER_COLLISION_RADIUS,
  PLAYER_JUMP_CONFIG,
  PLAYER_MOVEMENT_CONFIG,
} from './constants';
import type { MapVoidFallSpec } from '../maps/types';
import type { PlayerAction, PlayerInputPayload } from './types';

export interface MovablePlayerState {
  x: number;
  y?: number;
  z: number;
  rotationY: number;
  vx: number;
  vz: number;
  verticalVelocity?: number;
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

  if (typeof record.moveX === 'number' && Number.isFinite(record.moveX)) {
    sanitized.moveX = Math.max(-1, Math.min(1, record.moveX));
  }

  if (typeof record.moveZ === 'number' && Number.isFinite(record.moveZ)) {
    sanitized.moveZ = Math.max(-1, Math.min(1, record.moveZ));
  }

  if (record.jump) {
    sanitized.jump = true;
  }

  if (typeof record.aimRotationY === 'number' && Number.isFinite(record.aimRotationY)) {
    sanitized.aimRotationY = normalizeYaw(record.aimRotationY);
  }

  if (typeof record.aimYaw === 'number' && Number.isFinite(record.aimYaw)) {
    sanitized.aimYaw = normalizeYaw(record.aimYaw);
  }

  if (typeof record.aimPitch === 'number' && Number.isFinite(record.aimPitch)) {
    sanitized.aimPitch = Math.max(-0.6, Math.min(0.9, record.aimPitch));
  }

  if (typeof record.aimTargetX === 'number' && Number.isFinite(record.aimTargetX)) {
    sanitized.aimTargetX = Math.max(-512, Math.min(512, record.aimTargetX));
  }

  if (typeof record.aimTargetZ === 'number' && Number.isFinite(record.aimTargetZ)) {
    sanitized.aimTargetZ = Math.max(-512, Math.min(512, record.aimTargetZ));
  }

  if (typeof record.seq === 'number' && Number.isFinite(record.seq) && record.seq >= 0) {
    sanitized.seq = Math.floor(record.seq);
  }

  return sanitized;
}

/**
 * Maximum absolute X/Z coordinate a player box center can occupy without overhanging the map edge.
 */
export function getMapMovementHalfBound(mapSize: number = UV_MAP_CONFIG.size): number {
  return Math.max(0, mapSize / 2 - PLAYER_MOVEMENT_CONFIG.halfExtent);
}

/**
 * Clamps player X/Z coordinates to stay inside the active map boundaries.
 */
export function clampPlayerToMap(
  x: number,
  z: number,
  mapSize: number = UV_MAP_CONFIG.size
): { x: number; z: number } {
  const halfBound = getMapMovementHalfBound(mapSize);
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
  const hasAnalog =
    (typeof input.moveX === 'number' && Number.isFinite(input.moveX)) ||
    (typeof input.moveZ === 'number' && Number.isFinite(input.moveZ));
  let forwardAxis = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  let strafeAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  if (hasAnalog) {
    const analogX =
      typeof input.moveX === 'number' && Number.isFinite(input.moveX)
        ? Math.max(-1, Math.min(1, input.moveX))
        : 0;
    const analogZ =
      typeof input.moveZ === 'number' && Number.isFinite(input.moveZ)
        ? Math.max(-1, Math.min(1, input.moveZ))
        : 0;
    if (Math.hypot(analogX, analogZ) > 0.05) {
      strafeAxis = analogX;
      forwardAxis = analogZ;
    }
  }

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

  const scale = hasAnalog && length < 1 ? 1 : 1 / length;

  return {
    dx: rawX * scale,
    dz: rawZ * scale,
    isMoving: true,
  };
}

export interface StepPlayerMovementOptions {
  /** Multiplier applied to base moveSpeed (clamped to 0..1.5, default 1). */
  moveSpeedMultiplier?: number;
  /** Playable square map dimension in meters (defaults to UV_MAP_CONFIG.size = 32). */
  mapSize?: number;
  /** Optional world solid structure boxes (cached via buildStructureColliders). */
  structureColliders?: readonly WorldBox[];
  /** Optional static solid map box colliders (e.g. border cliffs, ruins). */
  mapBoxes?: readonly WorldBox[];
  /** Optional pre-indexed spatial grid covering combined structure + map boxes. */
  solidBoxGrid?: SpatialBoxGrid;
  /** Optional static solid map circle colliders (e.g. tree trunks, boulders, pillars). */
  mapCircles?: readonly CircleCollider2D[];
  /** Optional pre-indexed spatial grid covering static map circles. */
  staticCircleGrid?: SpatialCircleGrid;
  /** Optional alive player / NPC horizontal circle colliders (excluding self). */
  actorColliders?: readonly CircleCollider2D[];
  /** Optional actor ID to ignore inside `actorColliders` (avoids per-actor array copies). */
  excludeActorId?: string;
  /** Horizontal solid collision radius (defaults to PLAYER_COLLISION_RADIUS = 0.38). */
  collisionRadius?: number;
  /** Optional floating-island deck bounds enabling ring-out falling into the void. */
  voidFall?: MapVoidFallSpec;
  /** Optional external horizontal knockback velocity (m/s) applied alongside movement. */
  knockbackVelocity?: { readonly vx: number; readonly vz: number };
}

const MIN_MOVING_SPEED_EPSILON = 0.05;
const VOID_LIP_DROP_EPSILON = 0.35;

/**
 * Integrates deterministic parabolic vertical jump physics anchored at `PLAYER_JUMP_CONFIG.baseY`.
 * When `hasGroundSupport` is false (stepped off a floating island), gravity pulls the entity
 * downward past `baseY` into the cloud void with no floor clamp.
 */
export function stepPlayerVerticalJump(
  entity: { y: number; verticalVelocity?: number },
  jumpRequested: boolean,
  dtSeconds: number,
  hasGroundSupport = true
): void {
  if (dtSeconds <= 0 || !Number.isFinite(dtSeconds)) {
    return;
  }
  const baseY = PLAYER_JUMP_CONFIG.baseY;
  let vy =
    typeof entity.verticalVelocity === 'number' && Number.isFinite(entity.verticalVelocity)
      ? entity.verticalVelocity
      : 0;
  const aboveDeckLip = entity.y >= baseY - VOID_LIP_DROP_EPSILON;

  if (!hasGroundSupport || !aboveDeckLip) {
    vy -= PLAYER_JUMP_CONFIG.gravity * dtSeconds;
    entity.y += vy * dtSeconds;
    entity.verticalVelocity = vy;
    return;
  }

  const isGrounded = entity.y <= baseY + 0.001 && vy <= 0;

  if (isGrounded) {
    entity.y = baseY;
    vy = 0;
    if (jumpRequested) {
      vy = PLAYER_JUMP_CONFIG.jumpVelocity;
    }
  }

  if (entity.y > baseY || vy > 0) {
    entity.y += vy * dtSeconds;
    vy -= PLAYER_JUMP_CONFIG.gravity * dtSeconds;
    if (entity.y <= baseY) {
      entity.y = baseY;
      vy = 0;
    }
  }

  entity.verticalVelocity = vy;
}

/**
 * Advances a player entity's horizontal position, velocity, facing yaw, and action
 * for a single simulation step, resolving solid structure/map/actor collisions when provided.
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

  const voidFall = options.voidFall;
  const baseY = PLAYER_JUMP_CONFIG.baseY;
  const distFromCenter = Math.hypot(entity.x, entity.z);
  const hasGroundSupport = voidFall ? distFromCenter <= voidFall.deckRadiusMeters : true;
  const belowDeckLip =
    Boolean(voidFall) && typeof entity.y === 'number' && entity.y < baseY - VOID_LIP_DROP_EPSILON;

  if (typeof entity.y === 'number') {
    stepPlayerVerticalJump(
      entity as { y: number; verticalVelocity?: number },
      Boolean(input.jump),
      dtSeconds,
      hasGroundSupport
    );
  }

  const hasAimRotation =
    typeof input.aimRotationY === 'number' && Number.isFinite(input.aimRotationY);
  if (hasAimRotation) {
    entity.rotationY = normalizeYaw(input.aimRotationY as number);
  }

  const mapSize = options.mapSize ?? UV_MAP_CONFIG.size;
  const structureColliders = options.structureColliders ?? [];
  const mapBoxes = options.mapBoxes ?? [];
  const mapCircles = options.mapCircles ?? [];
  const actorColliders = options.actorColliders ?? [];
  const solidBoxGrid = options.solidBoxGrid;
  const staticCircleGrid = options.staticCircleGrid;
  const solidBoxes = solidBoxGrid
    ? structureColliders
    : mapBoxes.length > 0
      ? [...structureColliders, ...mapBoxes]
      : structureColliders;
  const hasColliders =
    !belowDeckLip &&
    ((solidBoxGrid ? solidBoxGrid.size > 0 : solidBoxes.length > 0) ||
      actorColliders.length > 0 ||
      (staticCircleGrid ? staticCircleGrid.size > 0 : mapCircles.length > 0));
  const radius = options.collisionRadius ?? PLAYER_COLLISION_RADIUS;
  const halfBound = voidFall
    ? (voidFall.outerAirRadiusMeters ?? voidFall.deckRadiusMeters + 12)
    : getMapMovementHalfBound(mapSize);
  const resolveOptions =
    options.excludeActorId !== undefined || staticCircleGrid
      ? {
          excludeActorId: options.excludeActorId,
          staticCircleGrid,
        }
      : undefined;

  const kbVx = options.knockbackVelocity?.vx ?? 0;
  const kbVz = options.knockbackVelocity?.vz ?? 0;
  const hasKnockback = Math.hypot(kbVx, kbVz) > 0.05;

  const { dx, dz, isMoving } = computeCameraRelativeDirection(input);
  if (!isMoving && !hasKnockback) {
    entity.vx = 0;
    entity.vz = 0;
    entity.action = 'idle';
    if (hasColliders) {
      const resolved = resolvePositionAgainstColliders(
        entity.x,
        entity.z,
        radius,
        solidBoxes,
        actorColliders,
        halfBound,
        mapCircles,
        solidBoxGrid,
        resolveOptions
      );
      entity.x = resolved.x;
      entity.z = resolved.z;
    }
    if (belowDeckLip && voidFall) {
      const d = Math.hypot(entity.x, entity.z);
      if (d < voidFall.deckRadiusMeters + 0.05) {
        const push = voidFall.deckRadiusMeters + 0.05;
        const nx = d > 0.001 ? entity.x / d : 1;
        const nz = d > 0.001 ? entity.z / d : 0;
        entity.x = nx * push;
        entity.z = nz * push;
      }
    }
    return;
  }

  const rawMultiplier = options.moveSpeedMultiplier;
  const speedMultiplier =
    typeof rawMultiplier === 'number' && Number.isFinite(rawMultiplier)
      ? Math.max(0, Math.min(1.5, rawMultiplier))
      : 1;
  const airControl = belowDeckLip ? 0.35 : 1;
  const effectiveSpeed = PLAYER_MOVEMENT_CONFIG.moveSpeed * speedMultiplier * airControl;

  if (isMoving && !hasAimRotation) {
    entity.rotationY = Math.atan2(dx, dz);
  }

  const intendedVx = (isMoving ? dx * effectiveSpeed : 0) + kbVx;
  const intendedVz = (isMoving ? dz * effectiveSpeed : 0) + kbVz;
  const targetX = entity.x + intendedVx * dtSeconds;
  const targetZ = entity.z + intendedVz * dtSeconds;

  if (!hasColliders) {
    entity.vx = intendedVx;
    entity.vz = intendedVz;
    entity.action = isMoving ? 'move' : 'idle';
    entity.x = Math.max(-halfBound, Math.min(halfBound, targetX));
    entity.z = Math.max(-halfBound, Math.min(halfBound, targetZ));
  } else {
    const prevX = entity.x;
    const prevZ = entity.z;
    const resolved = stepSweptCircleMovement(
      prevX,
      prevZ,
      targetX,
      targetZ,
      radius,
      solidBoxes,
      actorColliders,
      halfBound,
      mapCircles,
      solidBoxGrid,
      resolveOptions
    );
    entity.x = resolved.x;
    entity.z = resolved.z;

    const actualVx = (resolved.x - prevX) / dtSeconds;
    const actualVz = (resolved.z - prevZ) / dtSeconds;
    if (Math.hypot(actualVx, actualVz) < MIN_MOVING_SPEED_EPSILON) {
      entity.vx = 0;
      entity.vz = 0;
      entity.action = 'idle';
    } else {
      entity.vx = actualVx;
      entity.vz = actualVz;
      entity.action = isMoving ? 'move' : 'idle';
    }
  }

  if (belowDeckLip && voidFall) {
    const d = Math.hypot(entity.x, entity.z);
    if (d < voidFall.deckRadiusMeters + 0.05) {
      const push = voidFall.deckRadiusMeters + 0.05;
      const nx = d > 0.001 ? entity.x / d : 1;
      const nz = d > 0.001 ? entity.z / d : 0;
      entity.x = nx * push;
      entity.z = nz * push;
    }
  }
}
