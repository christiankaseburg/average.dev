import {
  COMBAT_WEAPON_PROFILES,
  EMPTY_PLAYER_INPUT,
  PLAYER_COLLISION_RADIUS,
  PLAYER_MOVEMENT_CONFIG,
  buildStructureColliders,
} from '@average.dev/palisade-shared';
import { describe, expect, it } from 'vitest';
import type { RenderPlayerCharacter } from '../core/SceneLayer';
import { LocalPlayerPredictor } from './LocalPlayerPredictor';

function createPlayer(overrides: Partial<RenderPlayerCharacter> = {}): RenderPlayerCharacter {
  return {
    sessionId: 'local-1',
    name: 'Alice',
    color: '#2F855A',
    x: 0,
    y: 0.5,
    z: 0,
    rotationY: 0,
    vx: 0,
    vz: 0,
    action: 'idle',
    lastInputSeq: 0,
    isLocal: true,
    ...overrides,
  };
}

describe('LocalPlayerPredictor', () => {
  it('syncs initial spawn once and steps locally without resetting on repeated spawn sync', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 1, z: 2 }));

    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 }, 0.5);
    const moved = predictor.getState();
    expect(moved).not.toBeNull();
    expect(moved?.x).toBeCloseTo(1 + PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.5, 4);
    expect(moved?.action).toBe('move');

    // Repeated spawn sync for same session preserves local position
    predictor.syncFromSpawn(createPlayer({ x: 0, z: 0 }));
    expect(predictor.getState()?.x).toBeCloseTo(moved?.x ?? 0, 4);
  });

  it('drops acknowledged inputs and replays unacknowledged inputs on reconcile', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer());

    const input1 = { ...EMPTY_PLAYER_INPUT, forward: true, cameraYaw: 0, seq: 1 };
    const input2 = { ...EMPTY_PLAYER_INPUT, forward: true, cameraYaw: 0, seq: 2 };

    predictor.recordSentInput(input1, 0.1);
    predictor.stepFrame(input1, 0.1);
    predictor.recordSentInput(input2, 0.1);
    predictor.stepFrame(input2, 0.1);

    // Server acknowledges seq 1 at -0.6 and hasn't applied seq 2 yet
    const serverZAfterSeq1 = -PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.1;
    predictor.reconcile(
      createPlayer({
        z: serverZAfterSeq1,
        rotationY: Math.PI,
        lastInputSeq: 1,
      })
    );

    const state = predictor.getState();
    expect(state?.z).toBeCloseTo(-PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.2, 4);
  });

  it('snaps immediately when server discrepancy exceeds threshold and blends small drift', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 0, z: 0 }));

    // Small drift (0.4 units) should blend smoothly instead of snapping
    predictor.reconcile(createPlayer({ x: 0.4, z: 0, lastInputSeq: 0 }));
    const blended = predictor.getState();
    expect(blended?.x).toBeGreaterThan(0);
    expect(blended?.x).toBeLessThan(0.4);

    // Large drift (5.0 units) should snap immediately
    predictor.reconcile(createPlayer({ x: 5.0, z: -2.0, lastInputSeq: 0 }));
    const snapped = predictor.getState();
    expect(snapped?.x).toBeCloseTo(5.0, 4);
    expect(snapped?.z).toBeCloseTo(-2.0, 4);
  });

  it('uses elapsed timestamps when dtSeconds is omitted so rapid key sends do not double-count dt', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 0, z: 0 }));

    const right1 = { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0, seq: 1 };
    const right2 = { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0, seq: 2 };

    // First input at t=1000 uses default tick (0.05s); second input 5ms later uses 0.005s
    predictor.recordSentInput(right1, undefined, 1000);
    predictor.stepFrame(right1, 0.05);
    predictor.recordSentInput(right2, undefined, 1005);
    predictor.stepFrame(right2, 0.005);

    const predictedBefore = predictor.getState()!;
    expect(predictedBefore.x).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.055, 4);

    // Server acks seq 0; replaying seq 1 (0.05s) + seq 2 (0.005s) matches 0.055s exactly
    predictor.reconcile(createPlayer({ x: 0, z: 0, lastInputSeq: 0 }));
    expect(predictor.getState()?.x).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.055, 4);
  });

  it('slows local movement during attacks and replays exact slowed velocity on reconciliation', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 0, z: 0, weaponStyle: 'sword' }));

    const right1 = { ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0, seq: 1 };
    predictor.triggerAttack('sword');
    const swordMult = COMBAT_WEAPON_PROFILES.sword.steps[0].moveSpeedMultiplier;
    predictor.recordSentInput(right1, 0.1);
    predictor.stepFrame(right1, 0.1);

    const slowed = predictor.getState()!;
    expect(slowed.vx).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * swordMult, 4);
    expect(slowed.x).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * swordMult * 0.1, 4);

    // Reconcile against un-acked server position preserves slowed displacement cleanly
    predictor.reconcile(createPlayer({ x: 0, z: 0, lastInputSeq: 0 }));
    expect(predictor.getState()?.x).toBeCloseTo(
      PLAYER_MOVEMENT_CONFIG.moveSpeed * swordMult * 0.1,
      4
    );

    // After recovery window ends, movement returns to full speed
    predictor.stepFrame(right1, 0.8);
    expect(predictor.getState()?.vx).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed, 4);
  });

  it('predicts and reconciles structure walls, actor blocking, and idle build depenetration identically', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 0.5, z: 0 }));

    const wallBoxes = buildStructureColliders([
      {
        id: 'w1',
        structureId: 'wood_wall',
        x: 0.5,
        y: 0,
        z: 1.5,
        rotationY: 0,
        ownerSessionId: 'local-1',
        createdAt: 0,
      },
    ]);
    predictor.setStructureColliders(wallBoxes);

    // Record three 0.1s ticks (matching MAX_INPUT_DT_SECONDS) so replay matches full 0.3s push into wall
    for (let seq = 1; seq <= 3; seq += 1) {
      const moveSouth = { ...EMPTY_PLAYER_INPUT, backward: true, cameraYaw: 0, seq };
      predictor.recordSentInput(moveSouth, 0.1);
      predictor.stepFrame(moveSouth, 0.1);
    }
    expect(predictor.getState()?.z).toBeCloseTo(1.33 - PLAYER_COLLISION_RADIUS, 4);

    // Reconcile against un-acked server position replays through the same wall collider
    predictor.reconcile(createPlayer({ x: 0.5, z: 0, lastInputSeq: 0 }));
    expect(predictor.getState()?.z).toBeCloseTo(1.33 - PLAYER_COLLISION_RADIUS, 4);

    // Actor blocking stops head-on before overlapping alive actor (player is at z = 0.95)
    predictor.setStructureColliders([]);
    predictor.setActorColliders([{ id: 'other', x: 1.5, z: 0.95, radius: PLAYER_COLLISION_RADIUS }]);
    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 }, 0.3);
    expect(predictor.getState()?.x).toBeLessThanOrEqual(1.5 - PLAYER_COLLISION_RADIUS * 2 + 0.01);

    // Idle depenetration pushes player out when a wall is placed over them
    predictor.setActorColliders([]);
    const idleWall = buildStructureColliders([
      {
        id: 'w2',
        structureId: 'wood_wall',
        x: 0.5,
        y: 0,
        z: 1.05,
        rotationY: 0,
        ownerSessionId: 'local-1',
        createdAt: 0,
      },
    ]);
    predictor.setStructureColliders(idleWall);
    predictor.stepFrame(EMPTY_PLAYER_INPUT, 0.016);
    expect(predictor.getState()?.z).toBeLessThanOrEqual(0.88 - PLAYER_COLLISION_RADIUS + 0.001);
  });

  it('predicts vertical jump arc locally and preserves smooth landing', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 0, y: 0.5, z: 0 }));

    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, jump: true }, 0.05);
    const airborne = predictor.getState()!;
    expect(airborne.y).toBeGreaterThan(0.5);
    expect(airborne.verticalVelocity).toBeGreaterThan(0);

    // Server ack still grounded must NOT snap airborne local hop back to 0.5
    predictor.reconcile(createPlayer({ x: 0, y: 0.5, z: 0, lastInputSeq: 0 }));
    expect(predictor.getState()!.y).toBeGreaterThan(0.5);

    for (let i = 0; i < 30; i += 1) {
      predictor.stepFrame(EMPTY_PLAYER_INPUT, 0.05);
    }
    const landed = predictor.getState()!;
    expect(landed.y).toBe(0.5);
    expect(landed.verticalVelocity).toBe(0);
  });

  it('locks movement, attacks, facing overrides, and stale input replay during skill cast', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 2, y: 0.5, z: -1 }));

    const staleInput = { ...EMPTY_PLAYER_INPUT, forward: true, cameraYaw: 0, seq: 1 };
    predictor.recordSentInput(staleInput, 0.1);
    predictor.lockSkillCast(1.0, Math.PI / 2, { x: 2, y: 0.5, z: -1 });

    expect(predictor.isSkillCastLocked()).toBe(true);
    expect(predictor.triggerAttack('mage_hand')).toBeNull();

    // Movement, facing override, and sent input recording are ignored during cast
    predictor.setFacingYawOverride(-Math.PI);
    predictor.recordSentInput({ ...EMPTY_PLAYER_INPUT, right: true, seq: 2 }, 0.1);
    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, forward: true, right: true, jump: true }, 0.4);
    const during = predictor.getState()!;
    expect(during.x).toBeCloseTo(2, 4);
    expect(during.z).toBeCloseTo(-1, 4);
    expect(during.vx).toBe(0);
    expect(during.vz).toBe(0);
    expect(during.action).toBe('idle');
    expect(during.rotationY).toBeCloseTo(Math.PI / 2, 4);

    // Reconciling must NOT replay stale queued inputs while cast-locked
    predictor.reconcile(createPlayer({ x: 2, y: 0.5, z: -1, lastInputSeq: 0 }));
    expect(predictor.getState()?.z).toBeCloseTo(-1, 4);

    // Timer expiration unlocks movement cleanly
    predictor.stepFrame(EMPTY_PLAYER_INPUT, 0.7);
    expect(predictor.isSkillCastLocked()).toBe(false);
    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 }, 0.2);
    expect(predictor.getState()!.x).toBeGreaterThan(2);

    // Death also clears an active skill lock immediately
    predictor.lockSkillCast(3.0, 0);
    expect(predictor.isSkillCastLocked()).toBe(true);
    predictor.setLocalAlive(false);
    expect(predictor.isSkillCastLocked()).toBe(false);
  });

  it('supports extensible slowed/free skill cast policies and live until_launch aiming', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: 0, y: 0.5, z: 0 }));

    // Slowed policy allows movement at reduced speed while still blocking basic attacks and aiming live
    predictor.lockSkillCast(2.0, 0, undefined, {
      movementMode: 'slowed',
      moveSpeedMultiplier: 0.5,
      blockBasicActions: true,
      aimMode: 'until_launch',
      aimTrackingSeconds: 1.0,
    });
    expect(predictor.isSkillMovementLocked()).toBe(false);
    expect(predictor.isSkillBasicActionBlocked()).toBe(true);
    expect(predictor.isSkillAimTracking()).toBe(true);

    predictor.updateSkillAimYaw(1.2);
    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 }, 0.2);
    const slowed = predictor.getState()!;
    expect(slowed.x).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.5 * 0.2, 3);
    expect(slowed.rotationY).toBeCloseTo(1.2, 4);

    // Free policy permits full speed movement & basic attacks
    predictor.lockSkillCast(1.0, 0, undefined, {
      movementMode: 'free',
      blockBasicActions: false,
      aimMode: 'free',
    });
    expect(predictor.isSkillMovementLocked()).toBe(false);
    expect(predictor.isSkillBasicActionBlocked()).toBe(false);
    expect(predictor.isSkillAimTracking()).toBe(false);
  });

  it('freezes movement, clears pending inputs, and snaps cleanly during external controls lock', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.syncFromSpawn(createPlayer({ x: -4.8, y: 0.5, z: 0 }));

    predictor.recordSentInput({ ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0, seq: 1 }, 0.1);
    predictor.setExternalMovementLocked(true);
    expect(predictor.isMovementLocked()).toBe(true);

    // Trying to move or jump while locked produces zero displacement
    predictor.recordSentInput({ ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0, seq: 2 }, 0.1);
    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, right: true, jump: true, cameraYaw: 0 }, 0.4);
    expect(predictor.getState()?.x).toBeCloseTo(-4.8, 4);
    expect(predictor.getState()?.y).toBe(0.5);
    expect(predictor.getState()?.vx).toBe(0);
    expect(predictor.getState()?.action).toBe('idle');

    // Reconcile must not replay cleared inputs
    predictor.reconcile(createPlayer({ x: -4.8, y: 0.5, z: 0, lastInputSeq: 0 }));
    expect(predictor.getState()?.x).toBeCloseTo(-4.8, 4);

    // Unlocking restores immediate smooth movement
    predictor.setExternalMovementLocked(false);
    expect(predictor.isMovementLocked()).toBe(false);
    predictor.stepFrame({ ...EMPTY_PLAYER_INPUT, right: true, cameraYaw: 0 }, 0.2);
    expect(predictor.getState()!.x).toBeGreaterThan(-4.8);
  });
});
