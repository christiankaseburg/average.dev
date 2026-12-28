import { useEffect, useRef } from 'react';
import type { WeaponStyle } from '@average.dev/palisade-shared';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';

export interface AttackAimInfo {
  aimYaw: number;
  aimPitch: number;
}

export interface UseAttackInputOptions {
  engine: PalisadeEngine | null;
  localSessionId: string | null;
  weaponStyle?: WeaponStyle;
  enabled?: boolean;
  isBuildMode?: boolean;
  onAttack?: (
    weaponStyle: WeaponStyle,
    aim: AttackAimInfo,
    triggeredStep: 1 | 2,
    comboDelaySeconds: number
  ) => void;
}

const CLICK_DRAG_THRESHOLD_PX = 6;

/**
 * Reusable combat trigger shared by Playground and multiplayer Game rooms.
 * - Gates every attack via engine.tryTriggerLocalAttack so spam-clicking NEVER
 *   fires faster than the animation cadence.
 * - Supports holding down left-click in 3/4 and pointer-locked OTS views to
 *   loop smoothly through attacks/combos aimed at the live cursor/crosshair.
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

    let isHeld = false;
    let lastClientX: number | undefined;
    let lastClientY: number | undefined;
    let freeOrbitDownPos: { x: number; y: number } | null = null;
    let rafId: number | null = null;

    const attemptAttack = (clientX?: number, clientY?: number): void => {
      const activeStyle = weaponStyleRef.current;
      const aim = engine.computeAimFromPointer(clientX, clientY);
      const triggered = engine.tryTriggerLocalAttack(
        localSessionId,
        activeStyle,
        aim.aimYaw
      );
      if (!triggered) {
        return;
      }
      onAttackRef.current?.(
        activeStyle,
        { aimYaw: aim.aimYaw, aimPitch: aim.aimPitch },
        triggered.step,
        triggered.comboDelaySeconds
      );
    };

    const stopHoldLoop = (): void => {
      isHeld = false;
      freeOrbitDownPos = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const runHoldLoop = (): void => {
      if (!isHeld) {
        rafId = null;
        return;
      }
      const ui = engine.getUiSnapshot();
      if (ui.cameraCapabilities.usesPointerLock && !engine.isPointerLocked()) {
        stopHoldLoop();
        return;
      }
      attemptAttack(lastClientX, lastClientY);
      rafId = window.requestAnimationFrame(runHoldLoop);
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (event.button !== 0 || event.target !== canvas) {
        return;
      }

      const ui = engine.getUiSnapshot();
      if (ui.cameraCapabilities.usesPointerLock) {
        if (!engine.isPointerLocked()) {
          return;
        }
        isHeld = true;
        lastClientX = undefined;
        lastClientY = undefined;
        attemptAttack();
        if (rafId === null) {
          rafId = window.requestAnimationFrame(runHoldLoop);
        }
        return;
      }

      if (ui.cameraMode === 'free-orbit') {
        freeOrbitDownPos = { x: event.clientX, y: event.clientY };
        return;
      }

      // 3/4 view: left-click immediately fires and holding loops smoothly
      isHeld = true;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      attemptAttack(lastClientX, lastClientY);
      if (rafId === null) {
        rafId = window.requestAnimationFrame(runHoldLoop);
      }
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!isHeld) {
        return;
      }
      lastClientX = event.clientX;
      lastClientY = event.clientY;
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      if (freeOrbitDownPos) {
        const dist = Math.hypot(
          event.clientX - freeOrbitDownPos.x,
          event.clientY - freeOrbitDownPos.y
        );
        const cx = event.clientX;
        const cy = event.clientY;
        freeOrbitDownPos = null;
        if (dist <= CLICK_DRAG_THRESHOLD_PX) {
          attemptAttack(cx, cy);
        }
      }
      stopHoldLoop();
    };

    const onBlur = (): void => stopHoldLoop();

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      stopHoldLoop();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enabled, engine, isBuildMode, localSessionId]);
}
