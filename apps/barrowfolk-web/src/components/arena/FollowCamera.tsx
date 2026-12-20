import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerSnapshot } from '@average.dev/barrowfolk-shared';

export const DEFAULT_ISOMETRIC_CAMERA_YAW = Math.PI / 4;
export const DEFAULT_ISOMETRIC_DISTANCE = 22;
export const MIN_ISOMETRIC_DISTANCE = 11;
export const MAX_ISOMETRIC_DISTANCE = 36;
export const ISOMETRIC_ELEVATION_RAD = 0.91; // ~52 deg top-down isometric pitch

const FOCUS_HEIGHT = 0.6;
const ROTATE_DRAG_SENSITIVITY = 0.0075;
const ROTATE_KEY_SPEED_RAD = 1.9;
const ZOOM_WHEEL_SENSITIVITY = 0.015;
const ZOOM_KEY_SPEED = 14;
const YAW_SYNC_INTERVAL_MS = 50;
const YAW_SYNC_MIN_DELTA = 0.02;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

function normalizeAngle(rad: number): number {
  return Math.atan2(Math.sin(rad), Math.cos(rad));
}

export interface FollowCameraProps {
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  cameraYawRef?: RefObject<number>;
  onCameraYawChange?: (yaw: number) => void;
}

/**
 * Isometric top-down shooter camera centered on the local player.
 * - Scroll wheel or ArrowUp / ArrowDown: zoom in/out around the player.
 * - Hold middle mouse button + drag, or ArrowLeft / ArrowRight: orbit left/right.
 */
export function FollowCamera({
  localSessionId,
  playersRef,
  cameraYawRef,
  onCameraYawChange,
}: FollowCameraProps) {
  const { gl } = useThree();
  const targetRef = useRef(new THREE.Vector3(0, FOCUS_HEIGHT, 0));
  const desiredPosRef = useRef(new THREE.Vector3(14, 18, 14));
  const desiredLookRef = useRef(new THREE.Vector3(0, FOCUS_HEIGHT, 0));
  const snappedRef = useRef(false);

  const currentYawRef = useRef(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const targetYawRef = useRef(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const currentDistRef = useRef(DEFAULT_ISOMETRIC_DISTANCE);
  const targetDistRef = useRef(DEFAULT_ISOMETRIC_DISTANCE);

  const draggingRef = useRef(false);
  const lastDragXRef = useRef(0);
  const heldArrowsRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
  });

  const lastSyncedYawRef = useRef(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const lastSyncedAtRef = useRef(0);
  const onYawChangeRef = useRef(onCameraYawChange);
  onYawChangeRef.current = onCameraYawChange;

  useEffect(() => {
    const dom = gl.domElement;

    const handleMouseDown = (event: MouseEvent): void => {
      if (event.button !== 1) return;
      event.preventDefault();
      draggingRef.current = true;
      lastDragXRef.current = event.clientX;
    };

    const handleMouseMove = (event: MouseEvent): void => {
      if (!draggingRef.current) return;
      const dx = event.clientX - lastDragXRef.current;
      lastDragXRef.current = event.clientX;
      targetYawRef.current -= dx * ROTATE_DRAG_SENSITIVITY;
    };

    const handleMouseUp = (event: MouseEvent): void => {
      if (event.button === 1) {
        draggingRef.current = false;
      }
    };

    const handleAuxClick = (event: MouseEvent): void => {
      if (event.button === 1) event.preventDefault();
    };

    const handleWheel = (event: WheelEvent): void => {
      event.preventDefault();
      targetDistRef.current = clamp(
        targetDistRef.current + event.deltaY * ZOOM_WHEEL_SENSITIVITY,
        MIN_ISOMETRIC_DISTANCE,
        MAX_ISOMETRIC_DISTANCE
      );
    };

    const handleKey = (event: KeyboardEvent, pressed: boolean): void => {
      if (isEditableTarget(event.target)) return;
      switch (event.code) {
        case 'ArrowLeft':
          event.preventDefault();
          heldArrowsRef.current.left = pressed;
          break;
        case 'ArrowRight':
          event.preventDefault();
          heldArrowsRef.current.right = pressed;
          break;
        case 'ArrowUp':
          event.preventDefault();
          heldArrowsRef.current.up = pressed;
          break;
        case 'ArrowDown':
          event.preventDefault();
          heldArrowsRef.current.down = pressed;
          break;
        default:
          break;
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => handleKey(event, true);
    const handleKeyUp = (event: KeyboardEvent): void => handleKey(event, false);
    const handleBlur = (): void => {
      draggingRef.current = false;
      heldArrowsRef.current = { left: false, right: false, up: false, down: false };
    };

    dom.addEventListener('mousedown', handleMouseDown);
    dom.addEventListener('auxclick', handleAuxClick);
    dom.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      dom.removeEventListener('mousedown', handleMouseDown);
      dom.removeEventListener('auxclick', handleAuxClick);
      dom.removeEventListener('wheel', handleWheel);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [gl]);

  useFrame(({ camera }, delta) => {
    const arrows = heldArrowsRef.current;
    if (arrows.left) targetYawRef.current += ROTATE_KEY_SPEED_RAD * delta;
    if (arrows.right) targetYawRef.current -= ROTATE_KEY_SPEED_RAD * delta;
    if (arrows.up) {
      targetDistRef.current = clamp(
        targetDistRef.current - ZOOM_KEY_SPEED * delta,
        MIN_ISOMETRIC_DISTANCE,
        MAX_ISOMETRIC_DISTANCE
      );
    }
    if (arrows.down) {
      targetDistRef.current = clamp(
        targetDistRef.current + ZOOM_KEY_SPEED * delta,
        MIN_ISOMETRIC_DISTANCE,
        MAX_ISOMETRIC_DISTANCE
      );
    }

    const orbitAlpha = Math.min(1, delta * 12);
    currentYawRef.current = lerpAngle(
      currentYawRef.current,
      targetYawRef.current,
      orbitAlpha
    );
    currentDistRef.current = THREE.MathUtils.lerp(
      currentDistRef.current,
      targetDistRef.current,
      orbitAlpha
    );

    const normalizedYaw = normalizeAngle(currentYawRef.current);
    if (cameraYawRef) {
      cameraYawRef.current = normalizedYaw;
    }

    const now = performance.now();
    const yawDiff = Math.abs(
      normalizeAngle(normalizedYaw - lastSyncedYawRef.current)
    );
    if (
      now - lastSyncedAtRef.current >= YAW_SYNC_INTERVAL_MS &&
      yawDiff > YAW_SYNC_MIN_DELTA
    ) {
      lastSyncedYawRef.current = normalizedYaw;
      lastSyncedAtRef.current = now;
      onYawChangeRef.current?.(normalizedYaw);
    }

    const localPlayer = playersRef.current?.get(localSessionId);
    const px = localPlayer?.x ?? 0;
    const py = localPlayer?.y ?? 0;
    const pz = localPlayer?.z ?? 0;

    const horiz = currentDistRef.current * Math.cos(ISOMETRIC_ELEVATION_RAD);
    const vert = currentDistRef.current * Math.sin(ISOMETRIC_ELEVATION_RAD);

    desiredPosRef.current.set(
      px + Math.sin(currentYawRef.current) * horiz,
      py + FOCUS_HEIGHT + vert,
      pz + Math.cos(currentYawRef.current) * horiz
    );
    desiredLookRef.current.set(px, py + FOCUS_HEIGHT, pz);

    if (!snappedRef.current && localPlayer) {
      camera.position.copy(desiredPosRef.current);
      targetRef.current.copy(desiredLookRef.current);
      camera.lookAt(targetRef.current);
      snappedRef.current = true;
      return;
    }

    const followAlpha = Math.min(1, delta * 10);
    camera.position.lerp(desiredPosRef.current, followAlpha);
    targetRef.current.lerp(desiredLookRef.current, followAlpha);
    camera.lookAt(targetRef.current);
  });

  return null;
}
