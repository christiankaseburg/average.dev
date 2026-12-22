import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  PlacedStructureSnapshot,
  PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';
import { computeOrbitCameraPose, computeOtsCameraPose } from './camera/cameraMath';
import {
  ARPG_CAMERA_PARAMS,
  DEFAULT_CAMERA_PERSPECTIVE,
  DEFAULT_ISOMETRIC_CAMERA_YAW,
  DEFAULT_ISOMETRIC_DISTANCE,
  ISOMETRIC_ELEVATION_RAD,
  MAX_ISOMETRIC_DISTANCE,
  MIN_ISOMETRIC_DISTANCE,
  OTS_CAMERA_PARAMS,
  PERSPECTIVE_CONFIG,
  type CameraPerspective,
} from './camera/perspectiveConfig';

export {
  DEFAULT_ISOMETRIC_CAMERA_YAW,
  DEFAULT_ISOMETRIC_DISTANCE,
  MIN_ISOMETRIC_DISTANCE,
  MAX_ISOMETRIC_DISTANCE,
  ISOMETRIC_ELEVATION_RAD,
};

const FOCUS_HEIGHT = 0.6;
const ROTATE_DRAG_SENSITIVITY = 0.0075;
const ROTATE_KEY_SPEED_RAD = 1.9;
const ZOOM_WHEEL_SENSITIVITY = 0.015;
const ZOOM_KEY_SPEED = 14;
const OTS_LOOK_YAW_SENSITIVITY = 0.0024;
const OTS_LOOK_PITCH_SENSITIVITY = 0.0022;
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

export interface TouchLookDelta {
  dx: number;
  dy: number;
}

export interface FollowCameraProps {
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  perspective?: CameraPerspective;
  otsShoulderSide?: 1 | -1;
  isAdsActive?: boolean;
  pointerLockEnabled?: boolean;
  arenaSize?: number;
  structures?: readonly PlacedStructureSnapshot[];
  cameraYawRef?: RefObject<number>;
  touchLookDeltaRef?: RefObject<TouchLookDelta>;
  onCameraYawChange?: (yaw: number) => void;
  onPointerLockChange?: (locked: boolean) => void;
}

/**
 * Multi-perspective camera following the local player:
 * - isometric: 52° top-down with middle-drag / ArrowLeft-Right orbit and zoom.
 * - arpg: locked 3/4 PoE2-style angle with scroll zoom.
 * - ots: over-the-shoulder with Pointer Lock mouse look, ADS zoom, and wall pullback.
 */
export function FollowCamera({
  localSessionId,
  playersRef,
  perspective = DEFAULT_CAMERA_PERSPECTIVE,
  otsShoulderSide = 1,
  isAdsActive = false,
  pointerLockEnabled = false,
  arenaSize = 60,
  structures = [],
  cameraYawRef,
  touchLookDeltaRef,
  onCameraYawChange,
  onPointerLockChange,
}: FollowCameraProps) {
  const { gl } = useThree();
  const targetRef = useRef(new THREE.Vector3(0, FOCUS_HEIGHT, 0));
  const desiredPosRef = useRef(new THREE.Vector3(14, 18, 14));
  const desiredLookRef = useRef(new THREE.Vector3(0, FOCUS_HEIGHT, 0));
  const snappedRef = useRef(false);
  const prevPerspectiveRef = useRef<CameraPerspective>(perspective);

  const currentYawRef = useRef(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const targetYawRef = useRef(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const currentIsoDistRef = useRef(DEFAULT_ISOMETRIC_DISTANCE);
  const targetIsoDistRef = useRef(DEFAULT_ISOMETRIC_DISTANCE);
  const currentArpgDistRef = useRef<number>(ARPG_CAMERA_PARAMS.defaultDistance);
  const targetArpgDistRef = useRef<number>(ARPG_CAMERA_PARAMS.defaultDistance);
  const currentOtsPitchRef = useRef<number>(OTS_CAMERA_PARAMS.defaultPitchRad);
  const targetOtsPitchRef = useRef<number>(OTS_CAMERA_PARAMS.defaultPitchRad);
  const currentOtsDistRef = useRef<number>(OTS_CAMERA_PARAMS.defaultDistance);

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
  const onPointerLockChangeRef = useRef(onPointerLockChange);
  const perspectiveRef = useRef<CameraPerspective>(perspective);
  const structuresRef = useRef<readonly PlacedStructureSnapshot[]>(structures);
  onYawChangeRef.current = onCameraYawChange;
  onPointerLockChangeRef.current = onPointerLockChange;
  perspectiveRef.current = perspective;
  structuresRef.current = structures;

  useEffect(() => {
    const prev = prevPerspectiveRef.current;
    if (prev !== perspective) {
      draggingRef.current = false;
      if (perspective === 'arpg') {
        targetYawRef.current = ARPG_CAMERA_PARAMS.lockedYaw;
      } else if (perspective === 'ots') {
        const localPlayer = playersRef.current?.get(localSessionId);
        if (localPlayer) {
          // Align camera behind player's facing direction (fwd = -sin(yaw), -cos(yaw)).
          targetYawRef.current = normalizeAngle(localPlayer.rotationY + Math.PI);
        }
        targetOtsPitchRef.current = OTS_CAMERA_PARAMS.defaultPitchRad;
      }
      prevPerspectiveRef.current = perspective;
    }

    if (
      (perspective !== 'ots' || !pointerLockEnabled) &&
      typeof document !== 'undefined' &&
      document.pointerLockElement === gl.domElement
    ) {
      document.exitPointerLock?.();
    }
  }, [perspective, pointerLockEnabled, gl, localSessionId, playersRef]);

  useEffect(() => {
    const dom = gl.domElement;

    const handlePointerLockChange = (): void => {
      onPointerLockChangeRef.current?.(document.pointerLockElement === dom);
    };

    const handleMouseDown = (event: MouseEvent): void => {
      if (event.button !== 1) return;
      event.preventDefault();
      if (perspectiveRef.current !== 'isometric') return;
      draggingRef.current = true;
      lastDragXRef.current = event.clientX;
    };

    const handleMouseMove = (event: MouseEvent): void => {
      const mode = perspectiveRef.current;
      if (mode === 'ots' && document.pointerLockElement === dom) {
        targetYawRef.current -= event.movementX * OTS_LOOK_YAW_SENSITIVITY;
        targetOtsPitchRef.current = clamp(
          targetOtsPitchRef.current + event.movementY * OTS_LOOK_PITCH_SENSITIVITY,
          OTS_CAMERA_PARAMS.minPitchRad,
          OTS_CAMERA_PARAMS.maxPitchRad
        );
        return;
      }
      if (mode !== 'isometric' || !draggingRef.current) return;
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
      const mode = perspectiveRef.current;
      if (mode === 'ots') return;
      event.preventDefault();
      if (mode === 'arpg') {
        targetArpgDistRef.current = clamp(
          targetArpgDistRef.current + event.deltaY * ZOOM_WHEEL_SENSITIVITY,
          ARPG_CAMERA_PARAMS.minDistance,
          ARPG_CAMERA_PARAMS.maxDistance
        );
        return;
      }
      targetIsoDistRef.current = clamp(
        targetIsoDistRef.current + event.deltaY * ZOOM_WHEEL_SENSITIVITY,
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

    document.addEventListener('pointerlockchange', handlePointerLockChange);
    dom.addEventListener('mousedown', handleMouseDown);
    dom.addEventListener('auxclick', handleAuxClick);
    dom.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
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
    const mode = perspectiveRef.current;
    const arrows = heldArrowsRef.current;

    if (mode === 'isometric') {
      if (arrows.left) targetYawRef.current += ROTATE_KEY_SPEED_RAD * delta;
      if (arrows.right) targetYawRef.current -= ROTATE_KEY_SPEED_RAD * delta;
      if (arrows.up) {
        targetIsoDistRef.current = clamp(
          targetIsoDistRef.current - ZOOM_KEY_SPEED * delta,
          MIN_ISOMETRIC_DISTANCE,
          MAX_ISOMETRIC_DISTANCE
        );
      }
      if (arrows.down) {
        targetIsoDistRef.current = clamp(
          targetIsoDistRef.current + ZOOM_KEY_SPEED * delta,
          MIN_ISOMETRIC_DISTANCE,
          MAX_ISOMETRIC_DISTANCE
        );
      }
    } else if (mode === 'arpg') {
      targetYawRef.current = ARPG_CAMERA_PARAMS.lockedYaw;
      if (arrows.up) {
        targetArpgDistRef.current = clamp(
          targetArpgDistRef.current - ZOOM_KEY_SPEED * delta,
          ARPG_CAMERA_PARAMS.minDistance,
          ARPG_CAMERA_PARAMS.maxDistance
        );
      }
      if (arrows.down) {
        targetArpgDistRef.current = clamp(
          targetArpgDistRef.current + ZOOM_KEY_SPEED * delta,
          ARPG_CAMERA_PARAMS.minDistance,
          ARPG_CAMERA_PARAMS.maxDistance
        );
      }
    } else if (touchLookDeltaRef?.current) {
      const look = touchLookDeltaRef.current;
      if (look.dx !== 0 || look.dy !== 0) {
        targetYawRef.current -= look.dx * OTS_LOOK_YAW_SENSITIVITY * 1.4;
        targetOtsPitchRef.current = clamp(
          targetOtsPitchRef.current + look.dy * OTS_LOOK_PITCH_SENSITIVITY * 1.4,
          OTS_CAMERA_PARAMS.minPitchRad,
          OTS_CAMERA_PARAMS.maxPitchRad
        );
        look.dx = 0;
        look.dy = 0;
      }
    }

    const orbitAlpha = Math.min(1, delta * (mode === 'ots' ? 22 : 12));
    currentYawRef.current = lerpAngle(
      currentYawRef.current,
      targetYawRef.current,
      orbitAlpha
    );
    currentIsoDistRef.current = THREE.MathUtils.lerp(
      currentIsoDistRef.current,
      targetIsoDistRef.current,
      orbitAlpha
    );
    currentArpgDistRef.current = THREE.MathUtils.lerp(
      currentArpgDistRef.current,
      targetArpgDistRef.current,
      orbitAlpha
    );
    currentOtsPitchRef.current = THREE.MathUtils.lerp(
      currentOtsPitchRef.current,
      targetOtsPitchRef.current,
      orbitAlpha
    );
    const desiredOtsDist = isAdsActive
      ? OTS_CAMERA_PARAMS.adsDistance
      : OTS_CAMERA_PARAMS.defaultDistance;
    currentOtsDistRef.current = THREE.MathUtils.lerp(
      currentOtsDistRef.current,
      desiredOtsDist,
      Math.min(1, delta * 14)
    );

    if (camera instanceof THREE.PerspectiveCamera) {
      const desiredFov =
        mode === 'ots'
          ? isAdsActive
            ? OTS_CAMERA_PARAMS.adsFov
            : OTS_CAMERA_PARAMS.fov
          : PERSPECTIVE_CONFIG[mode].fov;
      const nextFov = THREE.MathUtils.lerp(
        camera.fov,
        desiredFov,
        Math.min(1, delta * 12)
      );
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }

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

    if (mode === 'ots') {
      const pose = computeOtsCameraPose({
        px,
        py,
        pz,
        yaw: currentYawRef.current,
        pitch: currentOtsPitchRef.current,
        distance: currentOtsDistRef.current,
        shoulderSide: otsShoulderSide,
        arenaSize,
        structures: structuresRef.current,
      });
      desiredPosRef.current.set(pose.pos[0], pose.pos[1], pose.pos[2]);
      desiredLookRef.current.set(pose.lookAt[0], pose.lookAt[1], pose.lookAt[2]);
    } else {
      const isArpg = mode === 'arpg';
      const pose = computeOrbitCameraPose({
        px,
        py,
        pz,
        yaw: currentYawRef.current,
        distance: isArpg ? currentArpgDistRef.current : currentIsoDistRef.current,
        pitch: isArpg ? ARPG_CAMERA_PARAMS.pitchRad : ISOMETRIC_ELEVATION_RAD,
        focusHeight: FOCUS_HEIGHT,
      });
      desiredPosRef.current.set(pose.pos[0], pose.pos[1], pose.pos[2]);
      desiredLookRef.current.set(pose.lookAt[0], pose.lookAt[1], pose.lookAt[2]);
    }

    if (!snappedRef.current && localPlayer) {
      camera.position.copy(desiredPosRef.current);
      targetRef.current.copy(desiredLookRef.current);
      camera.lookAt(targetRef.current);
      snappedRef.current = true;
      return;
    }

    const followAlpha = Math.min(1, delta * (mode === 'ots' ? 18 : 10));
    camera.position.lerp(desiredPosRef.current, followAlpha);
    targetRef.current.lerp(desiredLookRef.current, followAlpha);
    camera.lookAt(targetRef.current);
  });

  return null;
}
