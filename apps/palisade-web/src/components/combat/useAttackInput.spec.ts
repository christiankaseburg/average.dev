import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameEngine } from '../../engine/core/GameEngine';
import { useAttackInput } from './useAttackInput';

function createFakeEngine(
  usesPointerLock = false,
  isLocked = false,
  cameraMode: 'three-quarter' | 'third-person' | 'free-orbit' = usesPointerLock
    ? 'third-person'
    : 'three-quarter'
) {
  const canvas = document.createElement('canvas');
  const tryTriggerLocalAttack = vi.fn(() => ({ step: 1 as const, comboDelaySeconds: 0 }));
  const engine = {
    getCanvasElement: () => canvas,
    getUiSnapshot: () => ({
      cameraMode,
      isPointerLocked: isLocked,
      cameraCapabilities: {
        showCrosshair: usesPointerLock,
        usesPointerLock,
        getControlsHint: () => '',
      },
    }),
    isPointerLocked: () => isLocked,
    computeAimFromPointer: () => ({ aimYaw: 0.4, aimPitch: 0, aimPoint: null }),
    tryTriggerLocalAttack,
  } as unknown as GameEngine;
  return { canvas, tryTriggerLocalAttack, engine };
}

describe('useAttackInput', () => {
  it('fires on left pointerdown in 3/4 mode, suppresses spam when gated, and stops on pointerup', () => {
    const { canvas, tryTriggerLocalAttack, engine } = createFakeEngine(false, false, 'three-quarter');
    const onAttack = vi.fn();

    const { unmount } = renderHook(() =>
      useAttackInput({
        engine,
        localSessionId: 'p1',
        enabled: true,
        isBuildMode: false,
        onAttack,
      })
    );

    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, clientY: 100 }));
    expect(tryTriggerLocalAttack).toHaveBeenCalledWith('p1', 'unarmed', 0.4, 'weapon_unarmed');
    expect(onAttack).toHaveBeenCalledWith(
      'unarmed',
      { aimYaw: 0.4, aimPitch: 0 },
      1,
      0,
      'weapon_unarmed'
    );

    // Spam click while engine cadence gate returns null -> onAttack must NOT fire
    onAttack.mockClear();
    tryTriggerLocalAttack.mockReturnValueOnce(null as never);
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, clientY: 100 }));
    expect(onAttack).not.toHaveBeenCalled();

    window.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: 100, clientY: 100 }));
    unmount();
  });

  it('loops attacks while holding left-click and stops on release', () => {
    const { canvas, tryTriggerLocalAttack, engine } = createFakeEngine(false, false, 'three-quarter');
    const onAttack = vi.fn();
    let rafCallback: FrameRequestCallback | null = null;
    const origRaf = window.requestAnimationFrame;
    const origCancel = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb;
      return 1;
    });
    window.cancelAnimationFrame = vi.fn();

    try {
      const { unmount } = renderHook(() =>
        useAttackInput({
          engine,
          localSessionId: 'p1',
          weaponStyle: 'mage_hand',
          enabled: true,
          isBuildMode: false,
          onAttack,
        })
      );

      canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 80, clientY: 90 }));
      expect(onAttack).toHaveBeenCalledTimes(1);

      // Next frame while held -> cadence blocks (returns null)
      tryTriggerLocalAttack.mockReturnValueOnce(null as never);
      rafCallback?.(16);
      expect(onAttack).toHaveBeenCalledTimes(1);

      // Next frame while held -> cadence opens step 2
      tryTriggerLocalAttack.mockReturnValueOnce({ step: 2, comboDelaySeconds: 0.15 });
      rafCallback?.(32);
      expect(onAttack).toHaveBeenCalledTimes(2);
      expect(onAttack).toHaveBeenLastCalledWith(
        'mage_hand',
        { aimYaw: 0.4, aimPitch: 0 },
        2,
        0.15,
        'weapon_mage_hands'
      );

      // Release stops the hold loop
      window.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: 80, clientY: 90 }));
      const countAtRelease = onAttack.mock.calls.length;
      rafCallback?.(48);
      expect(onAttack).toHaveBeenCalledTimes(countAtRelease);
      unmount();
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancel;
    }
  });

  it('disables attack when Build Mode is active and requires pointer lock in OTS mode', () => {
    const { canvas, tryTriggerLocalAttack, engine } = createFakeEngine(true, false);
    const { rerender, unmount } = renderHook(
      ({ isBuildMode }: { isBuildMode: boolean }) =>
        useAttackInput({
          engine,
          localSessionId: 'p1',
          enabled: true,
          isBuildMode,
        }),
      { initialProps: { isBuildMode: true } }
    );

    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }));
    expect(tryTriggerLocalAttack).not.toHaveBeenCalled();

    rerender({ isBuildMode: false });
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }));
    expect(tryTriggerLocalAttack).not.toHaveBeenCalled();
    unmount();

    const locked = createFakeEngine(true, true);
    const lockedHook = renderHook(() =>
      useAttackInput({
        engine: locked.engine,
        localSessionId: 'p1',
        enabled: true,
        isBuildMode: false,
      })
    );
    locked.canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }));
    expect(locked.tryTriggerLocalAttack).toHaveBeenCalledWith('p1', 'unarmed', 0.4, 'weapon_unarmed');
    lockedHook.unmount();
  });

  it('supports touch tap-to-attack and cancels pending attack when a second finger pinches', () => {
    vi.useFakeTimers();
    try {
      const { canvas, tryTriggerLocalAttack, engine } = createFakeEngine(
        false,
        false,
        'three-quarter'
      );
      const onAttack = vi.fn();
      const { unmount } = renderHook(() =>
        useAttackInput({
          engine,
          localSessionId: 'p1',
          enabled: true,
          isBuildMode: false,
          onAttack,
        })
      );

      // Quick 1-finger tap fires on pointerup
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: 1,
          pointerType: 'touch',
          clientX: 120,
          clientY: 140,
        })
      );
      expect(tryTriggerLocalAttack).not.toHaveBeenCalled();
      window.dispatchEvent(
        new PointerEvent('pointerup', {
          pointerId: 1,
          pointerType: 'touch',
          clientX: 120,
          clientY: 140,
        })
      );
      expect(tryTriggerLocalAttack).toHaveBeenCalledTimes(1);

      // 2-finger pinch cancels pending grace attack cleanly
      tryTriggerLocalAttack.mockClear();
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: 2,
          pointerType: 'touch',
          clientX: 100,
          clientY: 100,
        })
      );
      window.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: 3,
          pointerType: 'touch',
          clientX: 220,
          clientY: 100,
        })
      );
      vi.advanceTimersByTime(100);
      expect(tryTriggerLocalAttack).not.toHaveBeenCalled();
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});
