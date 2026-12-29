import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  SIM_RATE_HZ,
  normalizeYaw,
  type PlayerInputPayload,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { GameEngine } from '../../../../../engine/core/GameEngine';
import {
  KeyboardMovementInput,
  type MovementKeyState,
} from '../../../../../engine/input/KeyboardMovementInput';
import { sendCommand } from '../../../../../network/protocolClient';

export interface UseNetworkMovementOptions {
  activeRoom: Room | null;
  active: boolean;
  isPauseOpenRef: RefObject<boolean>;
  viewportEngineRef: RefObject<GameEngine | null>;
  recordSentInput: (input: PlayerInputPayload) => void;
  canJump: boolean;
}

/**
 * 20 Hz keyboard + analog touch movement pump synchronized with GameEngine's
 * LocalPlayerPredictor (forwarding exact analog moveX/moveZ axes).
 */
export function useNetworkMovement({
  activeRoom,
  active,
  isPauseOpenRef,
  viewportEngineRef,
  recordSentInput,
  canJump,
}: UseNetworkMovementOptions) {
  const movementInputRef = useRef<KeyboardMovementInput | null>(null);
  const touchMoveRef = useRef<{ moveX: number; moveZ: number }>({ moveX: 0, moveZ: 0 });
  const jumpQueuedRef = useRef(false);
  const touchJumpPendingRef = useRef(false);
  const sendMovementInputRef = useRef<((keys: MovementKeyState) => void) | null>(null);
  const inputSeqRef = useRef(0);
  const lastSentYawRef = useRef(0);
  const lastSentHasAimRef = useRef(false);
  const lastSentMovingRef = useRef(false);

  useEffect(() => {
    if (!activeRoom || !active) {
      return;
    }

    const inputTracker = new KeyboardMovementInput();
    movementInputRef.current = inputTracker;
    const tickIntervalMs = Math.round(1000 / SIM_RATE_HZ);
    let lastSentAttackAimYaw: number | null = null;

    const sendMovementInput = (keys: MovementKeyState): void => {
      if (isPauseOpenRef.current) {
        return;
      }
      const engine = viewportEngineRef.current;
      const movementContext = engine?.getCameraMovementContext();
      const cameraYaw = movementContext?.cameraYaw ?? 0;
      const aimRotationY = movementContext?.facingYawOverride;
      const jump = Boolean(keys.jump || jumpQueuedRef.current);
      jumpQueuedRef.current = false;
      const touchMag = Math.hypot(touchMoveRef.current.moveX, touchMoveRef.current.moveZ);
      const hasTouch = touchMag > 0.05;
      const isMoving =
        keys.forward || keys.backward || keys.left || keys.right || hasTouch;
      const isAttacking = Boolean(engine?.isLocalAttacking?.());
      const liveAim = isAttacking ? engine?.computeCurrentAim?.() : null;
      inputSeqRef.current += 1;
      lastSentYawRef.current = cameraYaw;
      lastSentHasAimRef.current = aimRotationY !== undefined;
      lastSentMovingRef.current = isMoving;
      lastSentAttackAimYaw = liveAim ? liveAim.aimYaw : null;

      const payload: PlayerInputPayload = {
        forward: keys.forward,
        backward: keys.backward,
        left: keys.left,
        right: keys.right,
        ...(jump ? { jump: true } : {}),
        ...(hasTouch
          ? { moveX: touchMoveRef.current.moveX, moveZ: touchMoveRef.current.moveZ }
          : {}),
        cameraYaw,
        seq: inputSeqRef.current,
      };
      if (aimRotationY !== undefined) {
        payload.aimRotationY = aimRotationY;
      }
      if (liveAim) {
        payload.aimYaw = liveAim.aimYaw;
        payload.aimPitch = liveAim.aimPitch;
      }

      sendCommand(activeRoom, CLIENT_COMMANDS.PLAYER_INPUT, payload);
      recordSentInput(payload);
    };
    sendMovementInputRef.current = sendMovementInput;

    const unsubscribe = inputTracker.subscribe((keys) => {
      sendMovementInput(keys);
    });

    const intervalId = window.setInterval(() => {
      const keys = inputTracker.getState();
      const hasTouch =
        Math.hypot(touchMoveRef.current.moveX, touchMoveRef.current.moveZ) > 0.05;
      const isMoving =
        keys.forward || keys.backward || keys.left || keys.right || hasTouch;
      const engine = viewportEngineRef.current;
      const movementContext = engine?.getCameraMovementContext();
      const currentYaw = movementContext?.cameraYaw ?? 0;
      const currentHasAim = movementContext?.facingYawOverride !== undefined;
      const yawChanged =
        Math.abs(normalizeYaw(currentYaw - lastSentYawRef.current)) > 0.02;
      const aimModeChanged = currentHasAim !== lastSentHasAimRef.current;
      const isAttacking = Boolean(engine?.isLocalAttacking?.());
      const liveAim = isAttacking ? engine?.computeCurrentAim?.() : null;
      const attackAimChanged =
        liveAim !== null &&
        liveAim !== undefined &&
        (lastSentAttackAimYaw === null ||
          Math.abs(normalizeYaw(liveAim.aimYaw - lastSentAttackAimYaw)) > 0.03);

      if (
        isMoving ||
        lastSentMovingRef.current ||
        yawChanged ||
        aimModeChanged ||
        attackAimChanged
      ) {
        sendMovementInput(keys);
      }
    }, tickIntervalMs);

    return () => {
      window.clearInterval(intervalId);
      unsubscribe();
      inputTracker.dispose();
      movementInputRef.current = null;
      sendMovementInputRef.current = null;
    };
  }, [active, activeRoom, isPauseOpenRef, recordSentInput, viewportEngineRef]);

  const handleTouchMoveChange = useCallback(
    (vector: { moveX: number; moveZ: number }): void => {
      touchMoveRef.current = vector;
    },
    []
  );

  const handleJump = useCallback((): void => {
    if (!activeRoom || !canJump) {
      return;
    }
    jumpQueuedRef.current = true;
    touchJumpPendingRef.current = true;
    const keys = movementInputRef.current?.getState() ?? {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
    };
    sendMovementInputRef.current?.({ ...keys, jump: true });
  }, [activeRoom, canJump]);

  const getMovementInput = useCallback((): MovementKeyState | null => {
    if (isPauseOpenRef.current) {
      return null;
    }
    const keys = movementInputRef.current?.getState();
    const touch = touchMoveRef.current;
    const touchJump = touchJumpPendingRef.current;
    if (touchJump) {
      touchJumpPendingRef.current = false;
    }
    const hasTouch = Math.hypot(touch.moveX, touch.moveZ) > 0.05;
    if (hasTouch || touchJump) {
      return {
        forward: Boolean(keys?.forward) || touch.moveZ > 0.25,
        backward: Boolean(keys?.backward) || touch.moveZ < -0.25,
        left: Boolean(keys?.left) || touch.moveX < -0.25,
        right: Boolean(keys?.right) || touch.moveX > 0.25,
        ...(hasTouch ? { moveX: touch.moveX, moveZ: touch.moveZ } : {}),
        jump: Boolean(keys?.jump) || touchJump,
      };
    }
    return keys ?? null;
  }, [isPauseOpenRef]);

  return {
    getMovementInput,
    handleTouchMoveChange,
    handleJump,
  };
}
