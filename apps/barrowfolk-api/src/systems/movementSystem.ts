import {
  MOVEMENT_CONSTANTS,
  resolveCircleVsStructures,
  type PlacedStructureSnapshot,
  type PlayerAction,
  type PlayerInputPayload,
} from '@average.dev/barrowfolk-shared';

export interface MovablePlayer {
  x: number;
  y: number;
  z: number;
  vy: number;
  rotationY: number;
  isAlive: boolean;
  action: PlayerAction;
}

export interface SpawnPosition {
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface StepMovementOptions {
  lockAction?: boolean;
  moveSpeedMultiplier?: number;
  structures?: readonly PlacedStructureSnapshot[];
}

export const EMPTY_PLAYER_INPUT: Readonly<PlayerInputPayload> = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

export function normalizeYaw(yaw: number): number {
  return Math.atan2(Math.sin(yaw), Math.cos(yaw));
}

export function sanitizePlayerInput(payload: unknown): PlayerInputPayload {
  if (typeof payload !== 'object' || payload === null) {
    return { ...EMPTY_PLAYER_INPUT };
  }

  const raw = payload as Partial<Record<keyof PlayerInputPayload, unknown>>;
  const sanitized: PlayerInputPayload = {
    forward: Boolean(raw.forward),
    backward: Boolean(raw.backward),
    left: Boolean(raw.left),
    right: Boolean(raw.right),
    jump: Boolean(raw.jump),
  };

  if (typeof raw.aimRotationY === 'number' && Number.isFinite(raw.aimRotationY)) {
    sanitized.aimRotationY = normalizeYaw(raw.aimRotationY);
  }

  if (typeof raw.cameraYaw === 'number' && Number.isFinite(raw.cameraYaw)) {
    sanitized.cameraYaw = normalizeYaw(raw.cameraYaw);
  }

  return sanitized;
}

export function computeSpawnPosition(index: number, arenaSize: number): SpawnPosition {
  const radius = Math.min(8, arenaSize * 0.25);
  const slotCount = 8;
  const ring = Math.floor(index / slotCount);
  const angleOffset = (ring % 2) * (Math.PI / slotCount);
  const angle = (index % slotCount) * ((Math.PI * 2) / slotCount) + angleOffset;
  const ringRadius = Math.max(2, radius - ring * 2);

  const x = Math.cos(angle) * ringRadius;
  const z = Math.sin(angle) * ringRadius;
  const rotationY = Math.atan2(-x, -z);

  return { x, y: 0, z, rotationY };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function stepPlayerMovement(
  player: MovablePlayer,
  input: PlayerInputPayload,
  dtSeconds: number,
  arenaSize: number,
  options: boolean | StepMovementOptions = false
): void {
  if (!player.isAlive || dtSeconds <= 0) return;

  const lockAction = typeof options === 'boolean' ? options : Boolean(options.lockAction);
  const moveSpeedMultiplier =
    typeof options === 'boolean' ? 1 : (options.moveSpeedMultiplier ?? 1);
  const structures = typeof options === 'boolean' ? undefined : options.structures;
  const hasStructures = Boolean(structures && structures.length > 0);

  const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const forward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const camYaw =
    typeof input.cameraYaw === 'number' && Number.isFinite(input.cameraYaw)
      ? input.cameraYaw
      : 0;

  // Rotate WASD input relative to the isometric camera yaw (exact match to world axes at camYaw = 0).
  let dx = strafe * Math.cos(camYaw) - forward * Math.sin(camYaw);
  let dz = -strafe * Math.sin(camYaw) - forward * Math.cos(camYaw);

  const inputLength = Math.hypot(dx, dz);
  if (inputLength > 0) {
    dx /= inputLength;
    dz /= inputLength;
  }

  const halfBound = Math.max(0, arenaSize / 2 - MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT);
  const isMoving = inputLength > 0;
  const effectiveSpeed = MOVEMENT_CONSTANTS.MOVE_SPEED * Math.max(0, moveSpeedMultiplier);
  const hasAimYaw =
    typeof input.aimRotationY === 'number' && Number.isFinite(input.aimRotationY);

  if (hasAimYaw) {
    player.rotationY = input.aimRotationY as number;
  }

  if (isMoving) {
    // When no cursor aim is provided, face the movement direction.
    if (!hasAimYaw) {
      player.rotationY = Math.atan2(dx, dz);
    }
    if (effectiveSpeed > 0) {
      const totalStepX = dx * effectiveSpeed * dtSeconds;
      const totalStepZ = dz * effectiveSpeed * dtSeconds;
      const moveDist = Math.hypot(totalStepX, totalStepZ);
      const steps =
        hasStructures && moveDist > 0.25 ? Math.max(1, Math.ceil(moveDist / 0.25)) : 1;
      const stepX = totalStepX / steps;
      const stepZ = totalStepZ / steps;

      for (let i = 0; i < steps; i += 1) {
        player.x += stepX;
        player.z += stepZ;
        if (hasStructures && structures) {
          const resolved = resolveCircleVsStructures(
            player.x,
            player.z,
            MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
            structures
          );
          player.x = resolved.x;
          player.z = resolved.z;
        }
        player.x = clamp(player.x, -halfBound, halfBound);
        player.z = clamp(player.z, -halfBound, halfBound);
      }
    } else if (hasStructures && structures) {
      const resolved = resolveCircleVsStructures(
        player.x,
        player.z,
        MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
        structures
      );
      player.x = clamp(resolved.x, -halfBound, halfBound);
      player.z = clamp(resolved.z, -halfBound, halfBound);
    }
    if (!lockAction) {
      player.action = 'run';
    }
  } else {
    if (hasStructures && structures) {
      const resolved = resolveCircleVsStructures(
        player.x,
        player.z,
        MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
        structures
      );
      player.x = clamp(resolved.x, -halfBound, halfBound);
      player.z = clamp(resolved.z, -halfBound, halfBound);
    }
    if (!lockAction) {
      player.action = 'idle';
    }
  }

  const isGrounded = player.y <= 0.001;
  if (input.jump && isGrounded && moveSpeedMultiplier > 0) {
    player.vy = MOVEMENT_CONSTANTS.JUMP_VELOCITY;
  }

  player.vy -= MOVEMENT_CONSTANTS.GRAVITY * dtSeconds;
  player.y += player.vy * dtSeconds;

  if (player.y <= 0) {
    player.y = 0;
    player.vy = 0;
  }
}
