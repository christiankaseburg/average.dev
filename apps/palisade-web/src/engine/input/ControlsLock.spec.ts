import { describe, expect, it } from 'vitest';
import { ControlsLockController } from './ControlsLock';

describe('ControlsLockController', () => {
  it('supports multiple independent lock reasons and scoped unlocking', () => {
    const lock = new ControlsLockController();
    expect(lock.getSnapshot()).toEqual({
      movementLocked: false,
      actionsLocked: false,
      cameraLocked: false,
      activeReasons: [],
    });

    lock.lock('duel_countdown', ['movement', 'actions']);
    expect(lock.isLocked('movement')).toBe(true);
    expect(lock.isLocked('actions')).toBe(true);
    expect(lock.isLocked('camera')).toBe(false);

    // Adding a second overlapping reason keeps movement locked after the first releases
    lock.setLock('cutscene', true, ['all']);
    expect(lock.isLocked('camera')).toBe(true);
    lock.unlock('duel_countdown');
    expect(lock.isLocked('movement')).toBe(true);
    expect(lock.isLocked('actions')).toBe(true);
    expect(lock.isLocked('camera')).toBe(true);

    lock.setLock('cutscene', false);
    expect(lock.getSnapshot()).toEqual({
      movementLocked: false,
      actionsLocked: false,
      cameraLocked: false,
      activeReasons: [],
    });

    lock.lock('stun', ['movement']);
    lock.clear();
    expect(lock.isLocked('movement')).toBe(false);
    expect(lock.getSnapshot().activeReasons).toEqual([]);
  });
});
