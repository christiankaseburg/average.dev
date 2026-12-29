export interface MovementKeyState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump?: boolean;
}

const EMPTY_KEYS: MovementKeyState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

const KEY_MAP: Readonly<Record<string, keyof MovementKeyState>> = {
  KeyW: 'forward',
  KeyS: 'backward',
  KeyA: 'left',
  KeyD: 'right',
  Space: 'jump',
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Pure TypeScript keyboard tracker for W/A/S/D movement input.
 * Ignores editable fields, filters repeat events, and clears held keys on window blur.
 */
export class KeyboardMovementInput {
  private state: MovementKeyState = { ...EMPTY_KEYS };
  private readonly listeners = new Set<(state: MovementKeyState) => void>();
  private readonly cleanup: (() => void) | null;
  private disposed = false;

  constructor() {
    if (typeof window === 'undefined') {
      this.cleanup = null;
      return;
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target)) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
      }
      if (event.repeat) {
        return;
      }
      const action = KEY_MAP[event.code];
      if (!action || this.state[action]) {
        return;
      }
      this.state = { ...this.state, [action]: true };
      this.emit();
    };

    const onKeyUp = (event: KeyboardEvent): void => {
      const action = KEY_MAP[event.code];
      if (!action || !this.state[action]) {
        return;
      }
      this.state = { ...this.state, [action]: false };
      this.emit();
    };

    const onBlur = (): void => {
      if (!this.hasActiveMovement()) {
        return;
      }
      this.state = { ...EMPTY_KEYS };
      this.emit();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    this.cleanup = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }

  getState(): MovementKeyState {
    return { ...this.state };
  }

  hasActiveMovement(): boolean {
    return (
      this.state.forward ||
      this.state.backward ||
      this.state.left ||
      this.state.right ||
      Boolean(this.state.jump)
    );
  }

  subscribe(listener: (state: MovementKeyState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.cleanup?.();
    this.listeners.clear();
  }

  private emit(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
