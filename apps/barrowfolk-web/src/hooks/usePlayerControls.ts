import { useEffect, useRef } from 'react';
import type { PlayerInputPayload, WeaponType } from '@average.dev/barrowfolk-shared';

// Arrow keys are reserved for Isometric camera rotation (Left/Right) and zoom (Up/Down).
const KEY_TO_ACTION: Readonly<Record<string, keyof PlayerInputPayload>> = {
  KeyW: 'forward',
  KeyS: 'backward',
  KeyA: 'left',
  KeyD: 'right',
  Space: 'jump',
};

const KEY_TO_WEAPON: Readonly<Record<string, WeaponType>> = {
  Digit1: 'unarmed',
  Digit2: 'sword',
  Digit3: 'bow',
  Digit4: 'hatchet',
  Digit5: 'pickaxe',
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

export interface PlayerControlCallbacks {
  onAttack?: (phase: 'start' | 'release') => void;
  onSelectWeapon?: (weapon: WeaponType) => void;
  onPickup?: () => void;
  onInteractHoldChange?: (holding: boolean) => void;
  onEscape?: () => void;
  onToggleInventory?: () => void;
  onToggleBuilder?: () => void;
  onBuilderRotate?: (direction: 1 | -1) => void;
  onBuilderCycleGrid?: () => void;
  onBuilderDeleteSelected?: () => void;
  onCyclePerspective?: () => void;
  onSwapShoulder?: () => void;
  onMovementKeyStart?: () => void;
  pickupEnabled?: boolean;
  inventoryToggleEnabled?: boolean;
  builderToggleEnabled?: boolean;
  builderActive?: boolean;
  perspectiveToggleEnabled?: boolean;
  otsActive?: boolean;
}

export function usePlayerControls(
  enabled: boolean,
  onInputChange: (input: PlayerInputPayload) => void,
  callbacks: PlayerControlCallbacks = {}
): void {
  const inputRef = useRef<PlayerInputPayload>({ ...EMPTY_INPUT });
  const attackHeldRef = useRef(false);
  const interactHeldRef = useRef(false);
  const inputCallbackRef = useRef(onInputChange);
  const attackCallbackRef = useRef(callbacks.onAttack);
  const weaponCallbackRef = useRef(callbacks.onSelectWeapon);
  const pickupCallbackRef = useRef(callbacks.onPickup);
  const interactHoldCallbackRef = useRef(callbacks.onInteractHoldChange);
  const escapeCallbackRef = useRef(callbacks.onEscape);
  const inventoryCallbackRef = useRef(callbacks.onToggleInventory);
  const builderToggleCallbackRef = useRef(callbacks.onToggleBuilder);
  const builderRotateCallbackRef = useRef(callbacks.onBuilderRotate);
  const builderCycleGridCallbackRef = useRef(callbacks.onBuilderCycleGrid);
  const builderDeleteCallbackRef = useRef(callbacks.onBuilderDeleteSelected);
  const cyclePerspectiveCallbackRef = useRef(callbacks.onCyclePerspective);
  const swapShoulderCallbackRef = useRef(callbacks.onSwapShoulder);
  const movementKeyStartCallbackRef = useRef(callbacks.onMovementKeyStart);
  const pickupEnabled = callbacks.pickupEnabled ?? enabled;
  const inventoryEnabled = Boolean(callbacks.inventoryToggleEnabled);
  const builderToggleEnabled = Boolean(callbacks.builderToggleEnabled);
  const builderActive = Boolean(callbacks.builderActive);
  const perspectiveToggleEnabled = callbacks.perspectiveToggleEnabled ?? enabled;
  const otsActive = Boolean(callbacks.otsActive);

  inputCallbackRef.current = onInputChange;
  attackCallbackRef.current = callbacks.onAttack;
  weaponCallbackRef.current = callbacks.onSelectWeapon;
  pickupCallbackRef.current = callbacks.onPickup;
  interactHoldCallbackRef.current = callbacks.onInteractHoldChange;
  escapeCallbackRef.current = callbacks.onEscape;
  inventoryCallbackRef.current = callbacks.onToggleInventory;
  builderToggleCallbackRef.current = callbacks.onToggleBuilder;
  builderRotateCallbackRef.current = callbacks.onBuilderRotate;
  builderCycleGridCallbackRef.current = callbacks.onBuilderCycleGrid;
  builderDeleteCallbackRef.current = callbacks.onBuilderDeleteSelected;
  cyclePerspectiveCallbackRef.current = callbacks.onCyclePerspective;
  swapShoulderCallbackRef.current = callbacks.onSwapShoulder;
  movementKeyStartCallbackRef.current = callbacks.onMovementKeyStart;

  useEffect(() => {
    const releaseInteractHold = (): void => {
      if (!interactHeldRef.current) return;
      interactHeldRef.current = false;
      interactHoldCallbackRef.current?.(false);
    };

    const resetAndEmit = (): void => {
      if (attackHeldRef.current) {
        attackHeldRef.current = false;
        attackCallbackRef.current?.('release');
      }
      releaseInteractHold();

      const current = inputRef.current;
      const hadActive =
        current.forward ||
        current.backward ||
        current.left ||
        current.right ||
        current.jump;

      if (!hadActive) return;

      inputRef.current = { ...EMPTY_INPUT };
      inputCallbackRef.current({ ...EMPTY_INPUT });
    };

    if (!enabled) {
      resetAndEmit();
    }
    if (!pickupEnabled) {
      releaseInteractHold();
    }

    const handleKey = (event: KeyboardEvent, pressed: boolean): void => {
      if (isEditableTarget(event.target)) return;

      if (
        inventoryEnabled &&
        pressed &&
        !event.repeat &&
        (event.code === 'KeyI' || event.code === 'Tab')
      ) {
        event.preventDefault();
        inventoryCallbackRef.current?.();
        return;
      }

      if (
        builderToggleEnabled &&
        pressed &&
        !event.repeat &&
        event.code === 'KeyB'
      ) {
        event.preventDefault();
        builderToggleCallbackRef.current?.();
        return;
      }

      if (pressed && !event.repeat && event.code === 'Escape') {
        escapeCallbackRef.current?.();
        return;
      }

      if (
        perspectiveToggleEnabled &&
        pressed &&
        !event.repeat &&
        event.code === 'KeyV'
      ) {
        event.preventDefault();
        cyclePerspectiveCallbackRef.current?.();
        return;
      }

      if (
        enabled &&
        otsActive &&
        !builderActive &&
        pressed &&
        !event.repeat &&
        event.code === 'KeyQ'
      ) {
        event.preventDefault();
        swapShoulderCallbackRef.current?.();
        return;
      }

      if (builderActive && pressed && !event.repeat) {
        if (event.code === 'KeyR') {
          event.preventDefault();
          builderRotateCallbackRef.current?.(event.shiftKey ? -1 : 1);
          return;
        }
        if (event.code === 'KeyG') {
          event.preventDefault();
          builderCycleGridCallbackRef.current?.();
          return;
        }
        if (event.code === 'Delete' || event.code === 'Backspace') {
          event.preventDefault();
          builderDeleteCallbackRef.current?.();
          return;
        }
      }

      if (event.code === 'KeyE') {
        if (pickupEnabled && pressed && !event.repeat) {
          if (!interactHeldRef.current) {
            interactHeldRef.current = true;
            interactHoldCallbackRef.current?.(true);
          }
          pickupCallbackRef.current?.();
        } else if (!pressed && interactHeldRef.current) {
          releaseInteractHold();
        }
        return;
      }

      if (!enabled) return;

      if (pressed && !event.repeat) {
        const weapon = KEY_TO_WEAPON[event.code];
        if (weapon) {
          weaponCallbackRef.current?.(weapon);
          return;
        }
      }

      if (!builderActive && (event.code === 'KeyF' || event.code === 'KeyJ')) {
        if (pressed && !event.repeat && !attackHeldRef.current) {
          attackHeldRef.current = true;
          attackCallbackRef.current?.('start');
        } else if (!pressed && attackHeldRef.current) {
          attackHeldRef.current = false;
          attackCallbackRef.current?.('release');
        }
        return;
      }

      const field = KEY_TO_ACTION[event.code];
      if (!field) return;

      if (event.code === 'Space' || event.code.startsWith('Arrow')) {
        event.preventDefault();
      }

      if (pressed && field !== 'jump') {
        movementKeyStartCallbackRef.current?.();
      }

      if (inputRef.current[field] === pressed) return;

      inputRef.current = {
        ...inputRef.current,
        [field]: pressed,
      };
      inputCallbackRef.current({ ...inputRef.current });
    };

    const handleKeyDown = (event: KeyboardEvent): void => handleKey(event, true);
    const handleKeyUp = (event: KeyboardEvent): void => handleKey(event, false);
    const handleVisibilityChange = (): void => {
      if (document.hidden) {
        resetAndEmit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', resetAndEmit);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', resetAndEmit);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resetAndEmit();
    };
  }, [
    enabled,
    inventoryEnabled,
    pickupEnabled,
    builderToggleEnabled,
    builderActive,
    perspectiveToggleEnabled,
    otsActive,
  ]);
}
