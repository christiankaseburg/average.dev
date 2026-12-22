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

  it('halts horizontal sliding while allowing aim rotation when moveSpeedMultiplier is 0', () => {
    const player = makePlayer({ x: 3, z: 4, y: 1, vy: 0, action: 'sword' });

    stepPlayerMovement(
      player,
      { ...EMPTY_PLAYER_INPUT, forward: true, right: true, jump: true },
      0.2,
      60,
      { lockAction: true, moveSpeedMultiplier: 0 }
    );

    expect(player.x).toBe(3);
    expect(player.z).toBe(4);
    expect(player.action).toBe('sword');
    expect(player.y).toBeLessThan(1);
    expect(player.rotationY).not.toBe(0);
  });

  it('applies cursor aimRotationY independently of movement direction', () => {
    const player = makePlayer({ x: 0, z: 0 });
    const aimEast = Math.PI / 2;

    // Stationary player still turns toward cursor aim
    stepPlayerMovement(player, { ...EMPTY_PLAYER_INPUT, aimRotationY: aimEast }, 0.1, 60);
    expect(player.rotationY).toBeCloseTo(aimEast);

    // Moving forward (-Z) keeps facing cursor aim (+X)
    stepPlayerMovement(
      player,
      { ...EMPTY_PLAYER_INPUT, forward: true, aimRotationY: aimEast },
      0.1,
      60
    );
    expect(player.z).toBeLessThan(0);
    expect(player.rotationY).toBeCloseTo(aimEast);

    expect(sanitizePlayerInput({ aimRotationY: Number.NaN }).aimRotationY).toBeUndefined();
    expect(sanitizePlayerInput({ aimRotationY: aimEast }).aimRotationY).toBeCloseTo(aimEast);
  });

  it('moves relative to isometric cameraYaw', () => {
    const dt = 0.5;
    const dist = MOVEMENT_CONSTANTS.MOVE_SPEED * dt;

    // Camera facing from +X toward origin (yaw = PI/2): forward moves along -X.
    const p1 = makePlayer({ x: 0, z: 0 });
    stepPlayerMovement(
      p1,
      { ...EMPTY_PLAYER_INPUT, forward: true, cameraYaw: Math.PI / 2 },
      dt,
      60
    );
    expect(p1.x).toBeCloseTo(-dist);
    expect(p1.z).toBeCloseTo(0);

    // Camera at isometric 45 deg (yaw = PI/4): forward moves diagonally along (-X, -Z).
    const p2 = makePlayer({ x: 0, z: 0 });
    stepPlayerMovement(
      p2,
      { ...EMPTY_PLAYER_INPUT, forward: true, cameraYaw: Math.PI / 4 },
      dt,
      60
    );
    expect(p2.x).toBeCloseTo(-dist * Math.SQRT1_2);
    expect(p2.z).toBeCloseTo(-dist * Math.SQRT1_2);
    expect(sanitizePlayerInput({ cameraYaw: Math.PI / 4 }).cameraYaw).toBeCloseTo(
      Math.PI / 4
    );
  });

  it('prevents players from running through solid fences, slides along walls, and stops at corners', () => {
    const fence = {
      id: 'f-1',
      buildableId: 'wood_fence',
      x: 0,
      y: 0,
      z: 0,
      rotationY: 0,
      ownerSessionId: 's-1',
      createdAt: 1000,
      health: 120,
      maxHealth: 120,
    };
    const sideFence = {
      id: 'f-2',
      buildableId: 'wood_fence',
      x: 1,
      y: 0,
      z: 1,
      rotationY: -Math.PI / 2,
      ownerSessionId: 's-1',
      createdAt: 1001,
      health: 120,
      maxHealth: 120,
    };

    // Head-on sprint at large dt (0.1s -> 0.8m step) cannot tunnel through the 0.35m fence.
    const runner = makePlayer({ x: 0, z: 1.0 });
    for (let i = 0; i < 10; i += 1) {
      stepPlayerMovement(
        runner,
        { ...EMPTY_PLAYER_INPUT, forward: true },
        0.1,
        60,
        { structures: [fence] }
      );
    }
    expect(runner.z).toBeCloseTo(0.175 + MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT, 3);

    // Diagonal push into L-corner slides along wall and stops before crossing either fence.
    const cornerRunner = makePlayer({ x: -0.2, z: 1.0 });
    for (let i = 0; i < 15; i += 1) {
      stepPlayerMovement(
        cornerRunner,
        { ...EMPTY_PLAYER_INPUT, forward: true, right: true },
        0.05,
        60,
        { structures: [fence, sideFence] }
      );
    }
    expect(cornerRunner.z).toBeGreaterThanOrEqual(
      0.175 + MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT - 1e-3
    );
    expect(cornerRunner.x).toBeLessThanOrEqual(
      1 - 0.175 - MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT + 1e-3
    );
  });

  it('prevents players from walking through circular tree and boulder obstacles', () => {
    const player = makePlayer({ x: 0, z: 2.0 });
    const tree = {
      x: 0,
      z: 0,
      radius: 0.55,
      height: 4.2,
      blocksMovement: true,
      blocksProjectiles: true,
    };

    for (let i = 0; i < 10; i += 1) {
      stepPlayerMovement(player, { ...EMPTY_PLAYER_INPUT, forward: true }, 0.05, 80, {
        obstacles: [tree],
      });
    }

    expect(player.z).toBeGreaterThanOrEqual(
      tree.radius + MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT - 0.005
    );
  });

  it('prevents jumping over or remaining outside the 3D arena containment box', () => {
    const arenaSize = 80;
    const wallInset = 0.15;
    const maxCoord = arenaSize / 2 - MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT - wallInset;
    const jumper = makePlayer({ x: maxCoord, z: -maxCoord });

    for (let i = 0; i < 10; i += 1) {
      stepPlayerMovement(
        jumper,
        { ...EMPTY_PLAYER_INPUT, right: true, forward: true, jump: true },
        0.05,
        arenaSize,
        { wallInset }
      );
    }

    expect(jumper.y).toBeGreaterThan(0);
    expect(jumper.x).toBeCloseTo(maxCoord);
    expect(jumper.z).toBeCloseTo(-maxCoord);

    // Even a stationary player placed outside is pulled back inside immediately.
    const escaped = makePlayer({ x: 50, y: 12, z: -50, vy: 8 });
    stepPlayerMovement(escaped, EMPTY_PLAYER_INPUT, 0.05, arenaSize, { wallInset });
    expect(escaped.x).toBeCloseTo(maxCoord);
    expect(escaped.z).toBeCloseTo(-maxCoord);
    expect(escaped.y).toBeLessThanOrEqual(8);
  });

  it('sanitizes analog moveX/moveZ and finite moveTargetX/moveTargetZ fields', () => {
    expect(
      sanitizePlayerInput({
        moveX: 2.5,
        moveZ: -1.8,
        moveTargetX: 12,
        moveTargetZ: -6,
      })
    ).toEqual({
      ...EMPTY_PLAYER_INPUT,
      moveX: 1,
      moveZ: -1,
      moveTargetX: 12,
      moveTargetZ: -6,
    });

    const malformed = sanitizePlayerInput({
      moveX: Number.NaN,
      moveZ: Infinity,
      moveTargetX: 4,
      moveTargetZ: Number.NaN,
    });
    expect(malformed.moveX).toBeUndefined();
    expect(malformed.moveZ).toBeUndefined();
    expect(malformed.moveTargetX).toBeUndefined();
    expect(malformed.moveTargetZ).toBeUndefined();
  });

  it('moves proportionally with analog joystick input relative to cameraYaw', () => {
    const player = makePlayer();
    const dt = 0.5;
    const expectedFull = MOVEMENT_CONSTANTS.MOVE_SPEED * dt;

    // Half-forward stick deflection at cameraYaw = 0 moves along -Z at half speed.
    stepPlayerMovement(
      player,
      { ...EMPTY_PLAYER_INPUT, moveX: 0, moveZ: 0.5, cameraYaw: 0 },
      dt,
      60
    );
    expect(player.x).toBeCloseTo(0);
    expect(player.z).toBeCloseTo(-expectedFull * 0.5);
    expect(player.action).toBe('run');

    // Oversized diagonal stick vector clamps magnitude to 1 and respects cameraYaw = PI/2.
    const rotated = makePlayer();
    stepPlayerMovement(
      rotated,
      { ...EMPTY_PLAYER_INPUT, moveX: 0, moveZ: 1, cameraYaw: Math.PI / 2 },
      dt,
      60
    );
    expect(rotated.x).toBeCloseTo(-expectedFull);
    expect(rotated.z).toBeCloseTo(0);
  });

  it('moves toward click-to-move target without overshoot and lets WASD override', () => {
    const player = makePlayer({ x: 0, z: 0 });

    // Target 1m ahead: a 0.5s tick at 8 m/s would travel 4m, so it must clamp at exactly 1m.
    stepPlayerMovement(
      player,
      { ...EMPTY_PLAYER_INPUT, moveTargetX: 1, moveTargetZ: 0 },
      0.5,
      60
    );
    expect(player.x).toBeCloseTo(1);
    expect(player.z).toBeCloseTo(0);
    expect(player.action).toBe('run');

    // Next tick within arrival radius (0.25m) stops moving and sets idle.
    stepPlayerMovement(
      player,
      { ...EMPTY_PLAYER_INPUT, moveTargetX: 1, moveTargetZ: 0 },
      0.1,
      60
    );
    expect(player.x).toBeCloseTo(1);
    expect(player.action).toBe('idle');

    // WASD always overrides an active click-to-move target.
    const overridePlayer = makePlayer({ x: 0, z: 0 });
    stepPlayerMovement(
      overridePlayer,
      { ...EMPTY_PLAYER_INPUT, left: true, moveTargetX: 10, moveTargetZ: 0 },
      0.5,
      60
    );
    expect(overridePlayer.x).toBeCloseTo(-MOVEMENT_CONSTANTS.MOVE_SPEED * 0.5);
  });
});
