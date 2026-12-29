import { describe, expect, it } from 'vitest';
import { buildStructureColliders } from '../collision';
import type { StructureSnapshot } from '../building';
import { UV_MAP_CONFIG, normalizeYaw } from '../world';
import {
  PLAYER_COLLISION_RADIUS,
  PLAYER_JUMP_CONFIG,
  PLAYER_MOVEMENT_CONFIG,
} from './constants';
import {
  EMPTY_PLAYER_INPUT,
  clampPlayerToMap,
  computeCameraRelativeDirection,
  getMapMovementHalfBound,
  sanitizePlayerInput,
  stepPlayerMovement,
  stepPlayerVerticalJump,
  type MovablePlayerState,
} from './movement';

function createEntity(overrides: Partial<MovablePlayerState> = {}): MovablePlayerState {
  return {
    x: 0,
    z: 0,
    rotationY: 0,
    vx: 0,
    vz: 0,
    action: 'idle',
    ...overrides,
  };
}

describe('palisade-shared movement helpers', () => {
  it('sanitizes untrusted client input payloads safely', () => {
    expect(sanitizePlayerInput(null)).toEqual(EMPTY_PLAYER_INPUT);
    expect(sanitizePlayerInput('invalid')).toEqual(EMPTY_PLAYER_INPUT);

    expect(
      sanitizePlayerInput({
        forward: 1,
        backward: 0,
        left: 'yes',
        right: false,
        cameraYaw: Math.PI * 2 + 0.5,
        seq: 42.9,
      })
    ).toEqual({
      forward: true,
      backward: false,
      left: true,
      right: false,
      cameraYaw: expect.closeTo(0.5, 5),
      seq: 42,
    });

    expect(
      sanitizePlayerInput({
        forward: true,
        cameraYaw: Number.NaN,
        seq: -3,
      })
    ).toEqual({
      forward: true,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
    });

    expect(
      sanitizePlayerInput({
        forward: false,
        cameraYaw: 0,
        aimYaw: Math.PI * 2 - 0.3,
        aimPitch: 2.5,
      })
    ).toEqual({
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      aimYaw: expect.closeTo(-0.3, 5),
      aimPitch: 0.9,
    });
  });

  it('computes cardinal movement relative to cameraYaw', () => {
    const fwdAtZero = computeCameraRelativeDirection({
      ...EMPTY_PLAYER_INPUT,
      forward: true,
      cameraYaw: 0,
    });
    expect(fwdAtZero.dx).toBeCloseTo(0, 5);
    expect(fwdAtZero.dz).toBeCloseTo(-1, 5);
    expect(fwdAtZero.isMoving).toBe(true);

    const rightAtZero = computeCameraRelativeDirection({
      ...EMPTY_PLAYER_INPUT,
      right: true,
      cameraYaw: 0,
    });
    expect(rightAtZero.dx).toBeCloseTo(1, 5);
    expect(rightAtZero.dz).toBeCloseTo(0, 5);

    const fwdAtHalfPi = computeCameraRelativeDirection({
      ...EMPTY_PLAYER_INPUT,
      forward: true,
      cameraYaw: Math.PI / 2,
    });
    expect(fwdAtHalfPi.dx).toBeCloseTo(-1, 5);
    expect(fwdAtHalfPi.dz).toBeCloseTo(0, 5);

    const fwdAtPi = computeCameraRelativeDirection({
      ...EMPTY_PLAYER_INPUT,
      forward: true,
      cameraYaw: Math.PI,
    });
    expect(fwdAtPi.dx).toBeCloseTo(0, 5);
    expect(fwdAtPi.dz).toBeCloseTo(1, 5);
  });

  it('normalizes diagonal input speed to match cardinal speed', () => {
    const entity = createEntity();
    stepPlayerMovement(
      entity,
      { ...EMPTY_PLAYER_INPUT, forward: true, right: true, cameraYaw: 0 },
      1
    );

    const speed = Math.hypot(entity.vx, entity.vz);
    expect(speed).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed, 5);
    expect(entity.action).toBe('move');
    expect(Math.hypot(entity.x, entity.z)).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed, 5);
    expect(entity.rotationY).toBeCloseTo(Math.atan2(entity.vx, entity.vz), 5);
  });

  it('stops velocity and switches to idle while preserving facing rotationY', () => {
    const entity = createEntity({ rotationY: 1.25, vx: 3, vz: -4, action: 'move' });
    stepPlayerMovement(entity, EMPTY_PLAYER_INPUT, 0.1);

    expect(entity.vx).toBe(0);
    expect(entity.vz).toBe(0);
    expect(entity.action).toBe('idle');
    expect(entity.rotationY).toBe(1.25);
  });

  it('clamps player position flush inside the UV map boundaries', () => {
    const halfBound = getMapMovementHalfBound();
    expect(halfBound).toBe(UV_MAP_CONFIG.size / 2 - PLAYER_MOVEMENT_CONFIG.halfExtent);
    expect(clampPlayerToMap(99, -99)).toEqual({ x: halfBound, z: -halfBound });

    const entity = createEntity({ x: halfBound - 0.1, z: 0 });
    stepPlayerMovement(entity, { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 }, 1);
    expect(entity.x).toBe(halfBound);
  });

  it('sanitizes aimRotationY and preserves camera-downrange facing while strafing, backing up, or idle', () => {
    expect(
      sanitizePlayerInput({
        right: true,
        cameraYaw: 0,
        aimRotationY: Math.PI * 3,
      })
    ).toEqual({
      forward: false,
      backward: false,
      left: false,
      right: true,
      cameraYaw: 0,
      aimRotationY: expect.closeTo(Math.PI, 5),
    });

    expect(
      sanitizePlayerInput({
        forward: true,
        cameraYaw: 0,
        aimRotationY: Number.NaN,
      })
    ).toEqual({
      forward: true,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
    });

    const entity = createEntity({ rotationY: 0 });
    const aimYaw = normalizeYaw(Math.PI / 2);

    // Standing idle still snaps facing to aimRotationY
    stepPlayerMovement(
      entity,
      { ...EMPTY_PLAYER_INPUT, cameraYaw: -Math.PI / 2, aimRotationY: aimYaw },
      0.1
    );
    expect(entity.action).toBe('idle');
    expect(entity.rotationY).toBeCloseTo(aimYaw, 5);

    // Strafing right moves perpendicular to camera while facing stays locked to aimRotationY
    stepPlayerMovement(
      entity,
      { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0, aimRotationY: Math.PI },
      0.5
    );
    expect(entity.x).toBeGreaterThan(0);
    expect(entity.z).toBeCloseTo(0, 5);
    expect(entity.rotationY).toBeCloseTo(Math.PI, 5);

    // Backing up moves backward while facing stays locked to aimRotationY
    stepPlayerMovement(
      entity,
      { ...EMPTY_PLAYER_INPUT, backward: true, cameraYaw: 0, aimRotationY: Math.PI },
      0.5
    );
    expect(entity.z).toBeGreaterThan(0);
    expect(entity.rotationY).toBeCloseTo(Math.PI, 5);
  });

  it('scales velocity and displacement by moveSpeedMultiplier and clamps extreme values', () => {
    const entity = createEntity();
    stepPlayerMovement(
      entity,
      { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 },
      1,
      { moveSpeedMultiplier: 0.5 }
    );
    expect(entity.vx).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.5, 5);
    expect(entity.x).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.5, 5);

    const clampedLow = createEntity();
    stepPlayerMovement(
      clampedLow,
      { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 },
      1,
      { moveSpeedMultiplier: -2 }
    );
    expect(clampedLow.vx).toBe(0);
    expect(clampedLow.x).toBe(0);

    const clampedHigh = createEntity();
    stepPlayerMovement(
      clampedHigh,
      { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 },
      1,
      { moveSpeedMultiplier: 5 }
    );
    expect(clampedHigh.vx).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 1.5, 5);
  });

  it('blocks and slides along structure colliders, transitions flat hits to idle, depenetrates idle players, and blocks alive actors', () => {
    const wall: StructureSnapshot = {
      id: 'w1',
      structureId: 'wood_wall',
      x: 0.5,
      y: 0,
      z: 0.5,
      rotationY: 0,
      ownerSessionId: 'host',
      createdAt: 0,
    };
    const boxes = buildStructureColliders([wall]);

    // Walk straight south (+Z) into north face of wall (z = 0.33 - 0.38 = -0.05)
    const blocked = createEntity({ x: 0.5, z: -0.3 });
    stepPlayerMovement(
      blocked,
      { ...EMPTY_PLAYER_INPUT, backward: true, cameraYaw: 0 },
      0.2,
      { structureColliders: boxes }
    );
    expect(blocked.z).toBeCloseTo(0.33 - PLAYER_COLLISION_RADIUS, 4);

    // Pressing flat into the wall settles velocity to 0 and action to idle
    stepPlayerMovement(
      blocked,
      { ...EMPTY_PLAYER_INPUT, backward: true, cameraYaw: 0 },
      0.1,
      { structureColliders: boxes }
    );
    expect(blocked.vx).toBeCloseTo(0, 4);
    expect(blocked.vz).toBeCloseTo(0, 4);
    expect(blocked.action).toBe('idle');

    // Moving diagonally (+X, +Z) slides cleanly along +X
    stepPlayerMovement(
      blocked,
      { ...EMPTY_PLAYER_INPUT, backward: true, right: true, cameraYaw: 0 },
      0.1,
      { structureColliders: boxes }
    );
    expect(blocked.x).toBeGreaterThan(0.5);
    expect(blocked.z).toBeCloseTo(0.33 - PLAYER_COLLISION_RADIUS, 4);
    expect(blocked.action).toBe('move');

    // Idle player inside a newly built wall is pushed cleanly out the nearest face
    const trapped = createEntity({ x: 0.5, z: 0.45 });
    stepPlayerMovement(trapped, EMPTY_PLAYER_INPUT, 0.05, { structureColliders: boxes });
    expect(trapped.z).toBeCloseTo(0.33 - PLAYER_COLLISION_RADIUS, 4);
    expect(trapped.action).toBe('idle');

    // Alive actor blocks player movement at sum of radii
    const runner = createEntity({ x: 0, z: 0 });
    stepPlayerMovement(
      runner,
      { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 },
      0.5,
      { actorColliders: [{ id: 'other', x: 1.5, z: 0, radius: PLAYER_COLLISION_RADIUS }] }
    );
    expect(runner.x).toBeCloseTo(1.5 - PLAYER_COLLISION_RADIUS * 2, 4);
  });

  it('sanitizes and supports analog moveX/moveZ axes while preserving boolean WASD fallback', () => {
    expect(
      sanitizePlayerInput({
        forward: false,
        cameraYaw: 0,
        moveX: 2.5,
        moveZ: -1.5,
      })
    ).toEqual({
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      moveX: 1,
      moveZ: -1,
    });

    const halfAnalog = computeCameraRelativeDirection({
      ...EMPTY_PLAYER_INPUT,
      cameraYaw: 0,
      moveX: 0.5,
      moveZ: 0,
    });
    expect(halfAnalog.isMoving).toBe(true);
    expect(halfAnalog.dx).toBeCloseTo(0.5, 5);
    expect(halfAnalog.dz).toBeCloseTo(0, 5);

    const deadzoneFallback = computeCameraRelativeDirection({
      ...EMPTY_PLAYER_INPUT,
      forward: true,
      cameraYaw: 0,
      moveX: 0.01,
      moveZ: 0.01,
    });
    expect(deadzoneFallback.isMoving).toBe(true);
    expect(deadzoneFallback.dx).toBeCloseTo(0, 5);
    expect(deadzoneFallback.dz).toBeCloseTo(-1, 5);
  });

  it('sanitizes jump flag and integrates parabolic vertical jump without double-jumping', () => {
    expect(sanitizePlayerInput({ forward: false, cameraYaw: 0, jump: 1 }).jump).toBe(true);
    expect(sanitizePlayerInput({ forward: false, cameraYaw: 0, jump: false }).jump).toBeUndefined();

    const entity = createEntity({ y: PLAYER_JUMP_CONFIG.baseY, verticalVelocity: 0 });
    stepPlayerMovement(entity, { ...EMPTY_PLAYER_INPUT, jump: true }, 0.05);
    expect(entity.y!).toBeGreaterThan(PLAYER_JUMP_CONFIG.baseY);
    const vyAfterFirst = entity.verticalVelocity!;
    expect(vyAfterFirst).toBeGreaterThan(0);

    // Mid-air jump request must NOT reset upward velocity (no double-jump)
    stepPlayerVerticalJump(entity as { y: number; verticalVelocity?: number }, true, 0.05);
    expect(entity.verticalVelocity!).toBeLessThan(vyAfterFirst);

    // Simulate until landing cleanly at baseY
    for (let i = 0; i < 40; i += 1) {
      stepPlayerMovement(entity, EMPTY_PLAYER_INPUT, 0.05);
    }
    expect(entity.y).toBe(PLAYER_JUMP_CONFIG.baseY);
    expect(entity.verticalVelocity).toBe(0);
  });
});
