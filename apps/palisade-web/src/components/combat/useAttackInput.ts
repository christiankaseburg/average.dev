import { useEffect, useRef } from 'react';
import type { WeaponStyle } from '@average.dev/palisade-shared';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';

export interface UseAttackInputOptions {
  engine: PalisadeEngine | null;
  localSessionId: string | null;
  weaponStyle?: WeaponStyle;
  enabled?: boolean;
  isBuildMode?: boolean;
  onAttack?: (weaponStyle: WeaponStyle) => void;
}

const CLICK_DRAG_THRESHOLD_PX = 6;

/**
 * Reusable left-click combat trigger shared by Playground and multiplayer Game rooms.
 * - Ignores left-click when Build Mode is active (capture-phase build tools own clicks).
 * - In pointer-locked 3rd-person mode, fires immediately on primary pointerdown.
 * - In 3/4 and free-orbit modes, fires only on short clicks (<= 6px movement) so
 *   dragging to orbit the camera never triggers an accidental attack.
 */
export function useAttackInput({
  engine,
  localSessionId,
  weaponStyle = 'unarmed',
  enabled = true,
  isBuildMode = false,
  onAttack,
}: UseAttackInputOptions): void {
  const onAttackRef = useRef(onAttack);
  const weaponStyleRef = useRef(weaponStyle);
  onAttackRef.current = onAttack;
  weaponStyleRef.current = weaponStyle;

  useEffect(() => {
    if (!enabled || isBuildMode || !engine || !localSessionId || typeof window === 'undefined') {
      return;
    }
    const canvas = engine.getCanvasElement();
    if (!canvas) {
      return;
    }

    let pointerDownPos: { x: number; y: number } | null = null;

    const triggerLocalAttack = (): void => {
      const activeStyle = weaponStyleRef.current;
      engine.dispatch({
        type: 'event/emitted',
        event: {
          type: 'evt:player:attack',
          sessionId: localSessionId,
          weaponStyle: activeStyle,
        },
      });
      onAttackRef.current?.(activeStyle);
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (event.button !== 0 || event.target !== canvas) {
        return;
      }

      if (engine.getUiSnapshot().cameraCapabilities.usesPointerLock) {
        // Only punch when already pointer-locked; the first click locks the cursor.
        if (engine.isPointerLocked()) {
          triggerLocalAttack();
        }
        return;
      }

      pointerDownPos = { x: event.clientX, y: event.clientY };
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (event.button !== 0 || !pointerDownPos) {
        return;
      }
      const dist = Math.hypot(
        event.clientX - pointerDownPos.x,
        event.clientY - pointerDownPos.y
      );
      pointerDownPos = null;
      if (dist <= CLICK_DRAG_THRESHOLD_PX) {
        triggerLocalAttack();
      }
    };

    const onBlur = (): void => {
      pointerDownPos = null;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enabled, engine, isBuildMode, localSessionId]);
}
