import {
  MOVEMENT_CONSTANTS,
  constrainEntityToArenaBox,
  resolveCircleVsObstacles,
  resolveCircleVsStructures,
  type ObstacleCircle,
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
  obstacles?: readonly ObstacleCircle[];
  wallInset?: number;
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

const ANALOG_DEADZONE = 0.05;
const CLICK_MOVE_ARRIVAL_RADIUS = 0.25;

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value));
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

  if (typeof raw.moveX === 'number' && Number.isFinite(raw.moveX)) {
    sanitized.moveX = clampUnit(raw.moveX);
  }

  if (typeof raw.moveZ === 'number' && Number.isFinite(raw.moveZ)) {
    sanitized.moveZ = clampUnit(raw.moveZ);
  }

  if (
    typeof raw.moveTargetX === 'number' &&
    Number.isFinite(raw.moveTargetX) &&
    typeof raw.moveTargetZ === 'number' &&
    Number.isFinite(raw.moveTargetZ)
  ) {
    sanitized.moveTargetX = raw.moveTargetX;
    sanitized.moveTargetZ = raw.moveTargetZ;
  }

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
  const obstacles = typeof options === 'boolean' ? undefined : options.obstacles;
  const wallInset = typeof options === 'boolean' ? 0 : (options.wallInset ?? 0);
  const hasStructures = Boolean(structures && structures.length > 0);
  const hasObstacles = Boolean(obstacles && obstacles.length > 0);
  const hasColliders = hasStructures || hasObstacles;

  const resolveCollisions = (): void => {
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
    if (hasObstacles && obstacles) {
      const resolved = resolveCircleVsObstacles(
        player.x,
        player.z,
        MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
        obstacles
      );
      player.x = resolved.x;
      player.z = resolved.z;
    }
  };

  const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const forward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const hasWasd = strafe !== 0 || forward !== 0;
  const camYaw =
    typeof input.cameraYaw === 'number' && Number.isFinite(input.cameraYaw)
      ? input.cameraYaw
      : 0;

  let dx = 0;
  let dz = 0;
  let speedScale = 1;
  let maxTravelDist = Infinity;

  if (hasWasd) {
    // Rotate WASD input relative to the active camera yaw (exact match to world axes at camYaw = 0).
    dx = strafe * Math.cos(camYaw) - forward * Math.sin(camYaw);
    dz = -strafe * Math.sin(camYaw) - forward * Math.cos(camYaw);
  } else {
    const analogX =
      typeof input.moveX === 'number' && Number.isFinite(input.moveX) ? clampUnit(input.moveX) : 0;
    const analogZ =
      typeof input.moveZ === 'number' && Number.isFinite(input.moveZ) ? clampUnit(input.moveZ) : 0;
    const analogMag = Math.hypot(analogX, analogZ);

    if (analogMag > ANALOG_DEADZONE) {
      const clampedMag = Math.min(1, analogMag);
      dx = analogX * Math.cos(camYaw) - analogZ * Math.sin(camYaw);
      dz = -analogX * Math.sin(camYaw) - analogZ * Math.cos(camYaw);
      speedScale = clampedMag;
    } else if (
      typeof input.moveTargetX === 'number' &&
      Number.isFinite(input.moveTargetX) &&
      typeof input.moveTargetZ === 'number' &&
      Number.isFinite(input.moveTargetZ)
    ) {
      const toX = input.moveTargetX - player.x;
      const toZ = input.moveTargetZ - player.z;
      const targetDist = Math.hypot(toX, toZ);
      if (targetDist > CLICK_MOVE_ARRIVAL_RADIUS) {
        dx = toX;
        dz = toZ;
        maxTravelDist = targetDist;
      }
    }
  }

  const inputLength = Math.hypot(dx, dz);
  if (inputLength > 0) {
    dx /= inputLength;
    dz /= inputLength;
  }

  const isMoving = inputLength > 0;
  const effectiveSpeed =
    MOVEMENT_CONSTANTS.MOVE_SPEED * Math.max(0, moveSpeedMultiplier) * speedScale;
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
      const stepDist = Math.min(effectiveSpeed * dtSeconds, maxTravelDist);
      const totalStepX = dx * stepDist;
      const totalStepZ = dz * stepDist;
      const moveDist = Math.hypot(totalStepX, totalStepZ);
      const steps =
        hasColliders && moveDist > 0.25 ? Math.max(1, Math.ceil(moveDist / 0.25)) : 1;
      const stepX = totalStepX / steps;
      const stepZ = totalStepZ / steps;

      for (let i = 0; i < steps; i += 1) {
        player.x += stepX;
        player.z += stepZ;
        if (hasColliders) {
          resolveCollisions();
        }
        constrainEntityToArenaBox(
          player,
          arenaSize,
          MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
          { wallInset }
        );
      }
    } else if (hasColliders) {
      resolveCollisions();
    }
    if (!lockAction) {
      player.action = 'run';
    }
  } else {
    if (hasColliders) {
      resolveCollisions();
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

  // Always enforce the 3D arena containment box at every altitude so players
  // cannot jump over, vault, or remain outside the perimeter boundary.
  constrainEntityToArenaBox(
    player,
    arenaSize,
    MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
    { wallInset }
  );
}
