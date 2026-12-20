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
    renderHook(() => usePlayerControls(true, onInputChange));

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    document.body.removeChild(input);

    expect(onInputChange).not.toHaveBeenCalled();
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
});
