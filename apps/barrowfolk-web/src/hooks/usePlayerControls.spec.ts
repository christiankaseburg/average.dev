import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePlayerControls } from './usePlayerControls';

describe('usePlayerControls', () => {
  it('emits WASD and Space state changes without key-repeat duplicates', () => {
    const onInputChange = vi.fn();
    renderHook(() => usePlayerControls(true, onInputChange));

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));

    expect(onInputChange).toHaveBeenCalledTimes(3);
    expect(onInputChange).toHaveBeenNthCalledWith(1, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: false,
    });
    expect(onInputChange).toHaveBeenNthCalledWith(2, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: true,
    });
    expect(onInputChange).toHaveBeenNthCalledWith(3, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: true,
    });
  });

  it('ignores key events originating from input elements', () => {
    const onInputChange = vi.fn();
    const onAttack = vi.fn();
    const onSelectWeapon = vi.fn();
    const onPickup = vi.fn();
    const onToggleInventory = vi.fn();
    renderHook(() =>
      usePlayerControls(true, onInputChange, {
        onAttack,
        onSelectWeapon,
        onPickup,
        onToggleInventory,
        inventoryToggleEnabled: true,
      })
    );

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
    document.body.removeChild(input);

    expect(onInputChange).not.toHaveBeenCalled();
    expect(onAttack).not.toHaveBeenCalled();
    expect(onSelectWeapon).not.toHaveBeenCalled();
    expect(onPickup).not.toHaveBeenCalled();
    expect(onToggleInventory).not.toHaveBeenCalled();
  });

  it('allows toggling inventory with KeyI even while movement is disabled', () => {
    const onInputChange = vi.fn();
    const onAttack = vi.fn();
    const onToggleInventory = vi.fn();
    renderHook(() =>
      usePlayerControls(false, onInputChange, {
        onAttack,
        onToggleInventory,
        inventoryToggleEnabled: true,
      })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));

    expect(onInputChange).not.toHaveBeenCalled();
    expect(onAttack).not.toHaveBeenCalled();
    expect(onToggleInventory).toHaveBeenCalledTimes(1);
  });

  it('triggers attack start/release on KeyF, pickup on KeyE, and weapon selection on Digit1-3', () => {
    const onInputChange = vi.fn();
    const onAttack = vi.fn();
    const onSelectWeapon = vi.fn();
    const onPickup = vi.fn();
    renderHook(() =>
      usePlayerControls(true, onInputChange, { onAttack, onSelectWeapon, onPickup })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));

    expect(onSelectWeapon).toHaveBeenNthCalledWith(1, 'sword');
    expect(onSelectWeapon).toHaveBeenNthCalledWith(2, 'bow');
    expect(onPickup).toHaveBeenCalledTimes(1);
    expect(onAttack).toHaveBeenNthCalledWith(1, 'start');
    expect(onAttack).toHaveBeenNthCalledWith(2, 'release');
    expect(onAttack).toHaveBeenCalledTimes(2);
  });

  it('resets active inputs on window blur', () => {
    const onInputChange = vi.fn();
    renderHook(() => usePlayerControls(true, onInputChange));

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    window.dispatchEvent(new Event('blur'));

    expect(onInputChange).toHaveBeenLastCalledWith({
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
    });
  });

  it('handles builder shortcuts and suppresses attacks while builder mode is active', () => {
    const onInputChange = vi.fn();
    const onAttack = vi.fn();
    const onToggleBuilder = vi.fn();
    const onBuilderRotate = vi.fn();
    const onBuilderCycleGrid = vi.fn();
    const onBuilderDeleteSelected = vi.fn();

    renderHook(() =>
      usePlayerControls(true, onInputChange, {
        onAttack,
        onToggleBuilder,
        onBuilderRotate,
        onBuilderCycleGrid,
        onBuilderDeleteSelected,
        builderToggleEnabled: true,
        builderActive: true,
      })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', shiftKey: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Delete' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));

    expect(onToggleBuilder).toHaveBeenCalledTimes(1);
    expect(onBuilderRotate).toHaveBeenNthCalledWith(1, 1);
    expect(onBuilderRotate).toHaveBeenNthCalledWith(2, -1);
    expect(onBuilderCycleGrid).toHaveBeenCalledTimes(1);
    expect(onBuilderDeleteSelected).toHaveBeenCalledTimes(1);
    expect(onAttack).not.toHaveBeenCalled();
  });

  it('emits onInteractHoldChange on KeyE press, release, and window blur without repeats', () => {
    const onInputChange = vi.fn();
    const onInteractHoldChange = vi.fn();
    renderHook(() =>
      usePlayerControls(true, onInputChange, { onInteractHoldChange })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    window.dispatchEvent(new Event('blur'));

    expect(onInteractHoldChange).toHaveBeenCalledTimes(4);
    expect(onInteractHoldChange).toHaveBeenNthCalledWith(1, true);
    expect(onInteractHoldChange).toHaveBeenNthCalledWith(2, false);
    expect(onInteractHoldChange).toHaveBeenNthCalledWith(3, true);
    expect(onInteractHoldChange).toHaveBeenNthCalledWith(4, false);
  });

  it('cycles perspective on KeyV, swaps shoulder on KeyQ only in OTS, and signals WASD start', () => {
    const onInputChange = vi.fn();
    const onCyclePerspective = vi.fn();
    const onSwapShoulder = vi.fn();
    const onMovementKeyStart = vi.fn();

    const { rerender } = renderHook(
      ({ otsActive }: { otsActive: boolean }) =>
        usePlayerControls(true, onInputChange, {
          onCyclePerspective,
          onSwapShoulder,
          onMovementKeyStart,
          otsActive,
        }),
      { initialProps: { otsActive: false } }
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }));
    expect(onCyclePerspective).toHaveBeenCalledTimes(1);
    expect(onSwapShoulder).not.toHaveBeenCalled();

    rerender({ otsActive: true });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }));
    expect(onSwapShoulder).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    expect(onMovementKeyStart).toHaveBeenCalledTimes(1);
  });
});
