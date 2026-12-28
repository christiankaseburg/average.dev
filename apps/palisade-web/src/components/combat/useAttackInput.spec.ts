import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';
import { useAttackInput } from './useAttackInput';

function createFakeEngine(usesPointerLock = false, isLocked = false) {
  const canvas = document.createElement('canvas');
  const dispatch = vi.fn();
  const engine = {
    getCanvasElement: () => canvas,
    getUiSnapshot: () => ({
      cameraMode: usesPointerLock ? 'third-person' : 'three-quarter',
      isPointerLocked: isLocked,
      cameraCapabilities: {
        showCrosshair: usesPointerLock,
        usesPointerLock,
        getControlsHint: () => '',
      },
    }),
    isPointerLocked: () => isLocked,
    dispatch,
  } as unknown as PalisadeEngine;
  return { canvas, dispatch, engine };
}

describe('useAttackInput', () => {
  it('triggers punch on short left-click and ignores drag-orbits in 3/4 mode', () => {
    const { canvas, dispatch, engine } = createFakeEngine(false, false);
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

    // Short click -> attack
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: 102, clientY: 101 }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'event/emitted',
      event: { type: 'evt:player:attack', sessionId: 'p1', weaponStyle: 'unarmed' },
    });
    expect(onAttack).toHaveBeenCalledWith('unarmed');

    // Drag orbit (>6px) -> ignored
    dispatch.mockClear();
    onAttack.mockClear();
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: 140, clientY: 110 }));
    expect(dispatch).not.toHaveBeenCalled();
    expect(onAttack).not.toHaveBeenCalled();

    unmount();
  });

  it('disables attack when Build Mode is active and requires pointer lock in OTS mode', () => {
    const { canvas, dispatch, engine } = createFakeEngine(true, false);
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
    expect(dispatch).not.toHaveBeenCalled();

    // Unlocked OTS click should not fire stray punch
    rerender({ isBuildMode: false });
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }));
    expect(dispatch).not.toHaveBeenCalled();
    unmount();

    // Locked OTS click fires immediately on pointerdown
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
    expect(locked.dispatch).toHaveBeenCalledWith({
      type: 'event/emitted',
      event: { type: 'evt:player:attack', sessionId: 'p1', weaponStyle: 'unarmed' },
    });
    lockedHook.unmount();
  });
});
