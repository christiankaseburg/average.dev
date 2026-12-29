import { describe, expect, it, vi } from 'vitest';
import { KeyboardMovementInput } from './KeyboardMovementInput';

describe('KeyboardMovementInput', () => {
  it('tracks WASD presses/releases and ignores duplicate repeats', () => {
    const input = new KeyboardMovementInput();
    const listener = vi.fn();
    input.subscribe(listener);

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));

    expect(input.getState()).toEqual({
      forward: true,
      backward: false,
      left: false,
      right: true,
      jump: false,
    });
    expect(input.hasActiveMovement()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    expect(input.getState()).toEqual({
      forward: false,
      backward: false,
      left: false,
      right: true,
      jump: false,
    });
    expect(listener).toHaveBeenCalledTimes(3);

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    expect(input.getState().jump).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    expect(input.getState().jump).toBe(false);

    input.dispose();
  });

  it('ignores keydowns targeting editable elements', () => {
    const input = new KeyboardMovementInput();
    const textField = document.createElement('input');
    document.body.appendChild(textField);

    textField.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    expect(input.hasActiveMovement()).toBe(false);

    document.body.removeChild(textField);
    input.dispose();
  });

  it('clears held keys on window blur and unsubscribes on dispose', () => {
    const input = new KeyboardMovementInput();
    const listener = vi.fn();
    input.subscribe(listener);

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
    expect(input.hasActiveMovement()).toBe(true);

    window.dispatchEvent(new Event('blur'));
    expect(input.hasActiveMovement()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    input.dispose();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }));
    expect(input.hasActiveMovement()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
