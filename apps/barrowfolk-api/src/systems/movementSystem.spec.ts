import { describe, expect, it } from 'vitest';
import { MOVEMENT_CONSTANTS } from '@average.dev/barrowfolk-shared';
import {
  EMPTY_PLAYER_INPUT,
  computeSpawnPosition,
  sanitizePlayerInput,
  stepPlayerMovement,
  type MovablePlayer,
} from './movementSystem';

function makePlayer(overrides: Partial<MovablePlayer> = {}): MovablePlayer {
  return {
    x: 0,
    y: 0,
    z: 0,
    vy: 0,
    rotationY: 0,
    isAlive: true,
    action: 'idle',
    ...overrides,
  };
}

describe('movementSystem', () => {
  it('sanitizes arbitrary payloads into boolean player inputs', () => {
    expect(sanitizePlayerInput(null)).toEqual(EMPTY_PLAYER_INPUT);
    expect(sanitizePlayerInput({ forward: 1, left: true, jump: 'yes' })).toEqual({
      forward: true,
      backward: false,
      left: true,
      right: false,
      jump: true,
    });
  });

  it('moves cardinally with WASD, updates rotation, and toggles run/idle action', () => {
    const player = makePlayer();
    const dt = 0.5;

    stepPlayerMovement(player, { ...EMPTY_PLAYER_INPUT, forward: true }, dt, 60);
    expect(player.z).toBeCloseTo(-MOVEMENT_CONSTANTS.MOVE_SPEED * dt);
    expect(player.x).toBeCloseTo(0);
    expect(player.action).toBe('run');

    stepPlayerMovement(player, { ...EMPTY_PLAYER_INPUT, right: true }, dt, 60);
    expect(player.x).toBeCloseTo(MOVEMENT_CONSTANTS.MOVE_SPEED * dt);
    expect(player.rotationY).toBeCloseTo(Math.PI / 2);

    stepPlayerMovement(player, EMPTY_PLAYER_INPUT, dt, 60);
    expect(player.action).toBe('idle');
  });

  it('normalizes diagonal movement speed to match cardinal speed', () => {
    const player = makePlayer();
    const dt = 0.5;

    stepPlayerMovement(
      player,
      { ...EMPTY_PLAYER_INPUT, forward: true, right: true },
      dt,
      60
    );

    const distance = Math.hypot(player.x, player.z);
    expect(distance).toBeCloseTo(MOVEMENT_CONSTANTS.MOVE_SPEED * dt);
  });

  it('clamps player position within arena bounds', () => {
    const arenaSize = 20;
    const maxCoord = arenaSize / 2 - MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT;
    const player = makePlayer({ x: maxCoord, z: -maxCoord });

    stepPlayerMovement(
      player,
      { ...EMPTY_PLAYER_INPUT, right: true, forward: true },
      1,
      arenaSize
    );

    expect(player.x).toBeCloseTo(maxCoord);
    expect(player.z).toBeCloseTo(-maxCoord);
  });

  it('jumps when grounded, prevents mid-air double jump, and lands via gravity', () => {
    const player = makePlayer();

    stepPlayerMovement(player, { ...EMPTY_PLAYER_INPUT, jump: true }, 0.05, 60);
    expect(player.y).toBeGreaterThan(0);
    expect(player.vy).toBeGreaterThan(0);

    const vyBeforeDoubleJump = player.vy;
    stepPlayerMovement(player, { ...EMPTY_PLAYER_INPUT, jump: true }, 0.05, 60);
    expect(player.vy).toBeLessThan(vyBeforeDoubleJump);

    // Step forward until landed
    for (let i = 0; i < 40; i += 1) {
      stepPlayerMovement(player, EMPTY_PLAYER_INPUT, 0.05, 60);
    }

    expect(player.y).toBe(0);
    expect(player.vy).toBe(0);
  });

  it('spawns sequential players at distinct non-overlapping positions inside the arena', () => {
    const first = computeSpawnPosition(0, 60);
    const second = computeSpawnPosition(1, 60);

    expect(Math.hypot(first.x - second.x, first.z - second.z)).toBeGreaterThan(1);
    expect(first.y).toBe(0);
    expect(second.y).toBe(0);
  });
});
