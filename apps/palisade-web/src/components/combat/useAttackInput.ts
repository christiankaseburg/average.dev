import { useEffect, useRef } from 'react';
import {
  resolveWeaponDefinition,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import type { GameEngine } from '../../engine/core/GameEngine';

export interface AttackAimInfo {
  aimYaw: number;
  aimPitch: number;
}

export interface UseAttackInputOptions {
  engine: GameEngine | null;
  localSessionId: string | null;
  weaponId?: WeaponId;
  weaponStyle?: WeaponStyle;
  enabled?: boolean;
  isBuildMode?: boolean;
  onAttack?: (
    weaponStyle: WeaponStyle,
    aim: AttackAimInfo,
    triggeredStep: 1 | 2,
    comboDelaySeconds: number,
    weaponId: WeaponId
  ) => void;
}

const CLICK_DRAG_THRESHOLD_PX = 6;
const TOUCH_PINCH_GRACE_MS = 45;

/**
 * Reusable combat trigger shared by Playground and multiplayer Game rooms.
 * - Gates every attack via engine.tryTriggerLocalAttack so spam-clicking NEVER
 *   fires faster than the animation cadence.
 * - Desktop: hold left-click in 3/4 and pointer-locked OTS views to loop attacks
 *   aimed at the live cursor/crosshair.
 * - Mobile touch: 1-finger tap or press-and-hold on the canvas aims and attacks
 *   continuously at the finger's ground coordinate (with a 45ms grace window so
 *   2-finger pinch/orbit cancels without firing a stray shot).
 */
export function useAttackInput({
  engine,
  localSessionId,
  weaponId,
  weaponStyle = 'unarmed',
  enabled = true,
  isBuildMode = false,
  onAttack,
}: UseAttackInputOptions): void {
  const onAttackRef = useRef(onAttack);
  const weaponStyleRef = useRef(weaponStyle);
  const weaponIdRef = useRef(weaponId);
  onAttackRef.current = onAttack;
  weaponStyleRef.current = weaponStyle;
  weaponIdRef.current = weaponId;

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
    let touchPointerId: number | null = null;
    let touchGraceTimer: number | null = null;
    let touchAttackStarted = false;
    let touchInterruptedByMulti = false;
    const activeTouchIds = new Set<number>();

    const clearTouchGrace = (): void => {
      if (touchGraceTimer !== null) {
        window.clearTimeout(touchGraceTimer);
        touchGraceTimer = null;
      }
    };

    const attemptAttack = (clientX?: number, clientY?: number): void => {
      const weaponDef = resolveWeaponDefinition(
        weaponIdRef.current,
        weaponStyleRef.current
      );
      const aim = engine.computeAimFromPointer(clientX, clientY);
      const triggered = engine.tryTriggerLocalAttack(
        localSessionId,
        weaponDef.style,
        aim.aimYaw,
        weaponDef.id
      );
      if (!triggered) {
        return;
      }
      onAttackRef.current?.(
        weaponDef.style,
        { aimYaw: aim.aimYaw, aimPitch: aim.aimPitch },
        triggered.step,
        triggered.comboDelaySeconds,
        weaponDef.id
      );
    };

    const stopHoldLoop = (): void => {
      clearTouchGrace();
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

    const onWindowTouchDown = (event: PointerEvent): void => {
      if (event.pointerType !== 'touch') {
        return;
      }
      activeTouchIds.add(event.pointerId);
      if (activeTouchIds.size >= 2) {
        touchInterruptedByMulti = true;
        stopHoldLoop();
      }
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (event.target !== canvas) {
        return;
      }

      if (event.pointerType === 'touch') {
        activeTouchIds.add(event.pointerId);
        if (activeTouchIds.size >= 2) {
          touchInterruptedByMulti = true;
          stopHoldLoop();
          return;
        }
        touchPointerId = event.pointerId;
        touchAttackStarted = false;
        touchInterruptedByMulti = false;
        lastClientX = event.clientX;
        lastClientY = event.clientY;
        clearTouchGrace();
        touchGraceTimer = window.setTimeout(() => {
          touchGraceTimer = null;
          if (touchInterruptedByMulti || activeTouchIds.size !== 1 || touchPointerId === null) {
            return;
          }
          touchAttackStarted = true;
          isHeld = true;
          attemptAttack(lastClientX, lastClientY);
          if (rafId === null) {
            rafId = window.requestAnimationFrame(runHoldLoop);
          }
        }, TOUCH_PINCH_GRACE_MS);
        return;
      }

      if (event.button !== 0) {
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
      if (event.pointerType === 'touch') {
        if (event.pointerId !== touchPointerId) {
          return;
        }
        lastClientX = event.clientX;
        lastClientY = event.clientY;
        return;
      }
      if (!isHeld) {
        return;
      }
      lastClientX = event.clientX;
      lastClientY = event.clientY;
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') {
        activeTouchIds.delete(event.pointerId);
        if (event.pointerId === touchPointerId) {
          const wasQuickTap = !touchAttackStarted && !touchInterruptedByMulti;
          const cx = event.clientX;
          const cy = event.clientY;
          touchPointerId = null;
          touchAttackStarted = false;
          stopHoldLoop();
          if (wasQuickTap && activeTouchIds.size === 0) {
            attemptAttack(cx, cy);
          }
        }
        if (activeTouchIds.size === 0) {
          touchInterruptedByMulti = false;
        }
        return;
      }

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

    const onBlur = (): void => {
      activeTouchIds.clear();
      touchPointerId = null;
      touchAttackStarted = false;
      touchInterruptedByMulti = false;
      stopHoldLoop();
    };

    window.addEventListener('pointerdown', onWindowTouchDown, { capture: true });
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      stopHoldLoop();
      activeTouchIds.clear();
      window.removeEventListener('pointerdown', onWindowTouchDown, { capture: true });
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enabled, engine, isBuildMode, localSessionId]);
}
