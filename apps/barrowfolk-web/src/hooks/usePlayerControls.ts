import { useEffect, useRef } from 'react';
import type { PlayerInputPayload } from '@average.dev/barrowfolk-shared';

const KEY_TO_ACTION: Readonly<Record<string, keyof PlayerInputPayload>> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'backward',
  ArrowDown: 'backward',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump',
};

const EMPTY_INPUT: PlayerInputPayload = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

export function usePlayerControls(
  enabled: boolean,
  onInputChange: (input: PlayerInputPayload) => void
): void {
  const inputRef = useRef<PlayerInputPayload>({ ...EMPTY_INPUT });
  const callbackRef = useRef(onInputChange);
  callbackRef.current = onInputChange;

  useEffect(() => {
    const resetAndEmit = (): void => {
      const current = inputRef.current;
      const hadActive =
        current.forward ||
        current.backward ||
        current.left ||
        current.right ||
        current.jump;

      if (!hadActive) return;

      inputRef.current = { ...EMPTY_INPUT };
      callbackRef.current({ ...EMPTY_INPUT });
    };

    if (!enabled) {
      resetAndEmit();
      return;
    }

    const handleKey = (event: KeyboardEvent, pressed: boolean): void => {
      if (isEditableTarget(event.target)) return;

      const field = KEY_TO_ACTION[event.code];
      if (!field) return;

      if (event.code === 'Space' || event.code.startsWith('Arrow')) {
        event.preventDefault();
      }

      if (inputRef.current[field] === pressed) return;

      inputRef.current = {
        ...inputRef.current,
        [field]: pressed,
      };
      callbackRef.current({ ...inputRef.current });
    };

    const handleKeyDown = (event: KeyboardEvent): void => handleKey(event, true);
    const handleKeyUp = (event: KeyboardEvent): void => handleKey(event, false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', resetAndEmit);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', resetAndEmit);
      resetAndEmit();
    };
  }, [enabled]);
}
