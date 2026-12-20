import {
  MOVEMENT_CONSTANTS,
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

export const EMPTY_PLAYER_INPUT: Readonly<PlayerInputPayload> = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

export function sanitizePlayerInput(payload: unknown): PlayerInputPayload {
  if (typeof payload !== 'object' || payload === null) {
    return { ...EMPTY_PLAYER_INPUT };
  }

  const raw = payload as Partial<Record<keyof PlayerInputPayload, unknown>>;
  return {
    forward: Boolean(raw.forward),
    backward: Boolean(raw.backward),
    left: Boolean(raw.left),
    right: Boolean(raw.right),
    jump: Boolean(raw.jump),
  };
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
  arenaSize: number
): void {
  if (!player.isAlive || dtSeconds <= 0) return;

  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dz = (input.backward ? 1 : 0) - (input.forward ? 1 : 0);

  if (dx !== 0 && dz !== 0) {
    const length = Math.hypot(dx, dz);
    dx /= length;
    dz /= length;
  }

  const halfBound = Math.max(0, arenaSize / 2 - MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT);
  const isMoving = dx !== 0 || dz !== 0;

  if (isMoving) {
    player.x = clamp(
      player.x + dx * MOVEMENT_CONSTANTS.MOVE_SPEED * dtSeconds,
      -halfBound,
      halfBound
    );
    player.z = clamp(
      player.z + dz * MOVEMENT_CONSTANTS.MOVE_SPEED * dtSeconds,
      -halfBound,
      halfBound
    );
    player.rotationY = Math.atan2(dx, dz);
    player.action = 'run';
  } else {
    player.action = 'idle';
  }

  const isGrounded = player.y <= 0.001;
  if (input.jump && isGrounded) {
    player.vy = MOVEMENT_CONSTANTS.JUMP_VELOCITY;
  }

  player.vy -= MOVEMENT_CONSTANTS.GRAVITY * dtSeconds;
  player.y += player.vy * dtSeconds;

  if (player.y <= 0) {
    player.y = 0;
    player.vy = 0;
  }
}
