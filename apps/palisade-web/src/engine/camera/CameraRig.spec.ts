import * as THREE from 'three';
import { normalizeYaw } from '@average.dev/palisade-shared';
import { describe, expect, it, vi } from 'vitest';
import type { CameraControlInput } from './CameraMode';
import { CameraRig } from './CameraRig';
import { ThirdPersonCameraMode } from './ThirdPersonCameraMode';
import { ThreeQuarterCameraMode } from './ThreeQuarterCameraMode';

function createCamera(): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 200);
}

function createIdleInput(overrides: Partial<CameraControlInput> = {}): CameraControlInput {
  return {
    arrowLeft: false,
    arrowRight: false,
    arrowUp: false,
    arrowDown: false,
    wheelDeltaY: 0,
    dragDeltaX: 0,
    dragDeltaY: 0,
    pinchDelta: 0,
    pointerLookDeltaX: 0,
    pointerLookDeltaY: 0,
    ...overrides,
  };
}

describe('CameraRig and camera modes', () => {
  it('defaults to three-quarter mode and switches cleanly between modes', () => {
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    const rig = new CameraRig({
      context: { camera, domElement },
      enableControls: false,
      initialTarget: { x: 2, y: 0.5, z: -1, rotationY: 0 },
    });

    expect(rig.getModeId()).toBe('three-quarter');
    expect(rig.getCameraYaw()).toBeCloseTo(Math.PI / 4, 4);
    expect(rig.getAimRotationY()).toBeUndefined();

    rig.setMode('third-person', { x: 2, y: 0.5, z: -1, rotationY: Math.PI / 2 });
    expect(rig.getModeId()).toBe('third-person');
    expect(rig.getCameraYaw()).toBeCloseTo(normalizeYaw(Math.PI / 2 + Math.PI), 4);
    expect(rig.getAimRotationY()).toBeCloseTo(Math.PI / 2, 4);

    rig.setMode('free-orbit', { x: 2, y: 0.5, z: -1, rotationY: 0 });
    expect(rig.getModeId()).toBe('free-orbit');
    expect(rig.getAimRotationY()).toBeUndefined();

    rig.dispose();
  });

  it('follows the player, orbits/tilts with arrows, and clamps zoom in 3/4 mode', () => {
    const camera = createCamera();
    const mode = new ThreeQuarterCameraMode();
    mode.activate({ camera, domElement: null }, { x: 0, y: 0.5, z: 0, rotationY: 0 });

    const initialYaw = mode.getCameraYaw();
    for (let i = 0; i < 40; i += 1) {
      mode.update(
        0.05,
        { x: 6, y: 0.5, z: -4, rotationY: 0 },
        createIdleInput({ arrowLeft: true, wheelDeltaY: -1000 })
      );
    }

    expect(mode.getCameraYaw()).toBeLessThan(initialYaw);
    const distToPlayer = Math.hypot(
      camera.position.x - 6,
      camera.position.y - 0.85,
      camera.position.z - -4
    );
    expect(distToPlayer).toBeGreaterThanOrEqual(6.9);
    expect(distToPlayer).toBeLessThanOrEqual(7.5);
  });

  it('drives OTS camera exclusively via pointer lock deltas with unclamped yaw and clamped pitch', () => {
    const camera = createCamera();
    const mode = new ThirdPersonCameraMode();
    mode.activate({ camera, domElement: null }, { x: 1, y: 0.5, z: 2, rotationY: Math.PI });

    expect(mode.usesPointerLock).toBe(true);
    expect(mode.getCameraYaw()).toBeCloseTo(0, 4);
    expect(mode.getAimRotationY()).toBeCloseTo(Math.PI, 4);

    // Arrow keys and drag deltas must NOT move OTS camera
    mode.update(
      0.1,
      { x: 1, y: 0.5, z: 2, rotationY: Math.PI },
      createIdleInput({ arrowLeft: true, arrowUp: true, dragDeltaX: 500, dragDeltaY: 500 })
    );
    expect(mode.getCameraYaw()).toBeCloseTo(0, 4);

    // Unclamped 360° yaw rotation via mouse delta
    mode.update(
      0.016,
      { x: 1, y: 0.5, z: 2, rotationY: Math.PI },
      createIdleInput({ pointerLookDeltaX: 500 })
    );
    const expectedYaw = normalizeYaw(-500 * 0.0024);
    expect(mode.getCameraYaw()).toBeCloseTo(expectedYaw, 4);
    expect(mode.getAimRotationY()).toBeCloseTo(normalizeYaw(expectedYaw + Math.PI), 4);

    // Pitch downward heavily stays clamped above ground
    mode.update(
      0.016,
      { x: 1, y: 0.5, z: 2, rotationY: Math.PI },
      createIdleInput({ pointerLookDeltaY: -10000 })
    );
    expect(camera.position.y).toBeGreaterThanOrEqual(0.35);

    // Pitch upward heavily does not flip past vertical
    mode.update(
      0.016,
      { x: 1, y: 0.5, z: 2, rotationY: Math.PI },
      createIdleInput({ pointerLookDeltaY: 10000 })
    );
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    expect(forward.y).toBeGreaterThan(-0.95);
    expect(forward.y).toBeLessThan(0.95);
  });

  it('acquires and releases Pointer Lock when entering/exiting OTS mode and on click/dispose', () => {
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    const requestPointerLock = vi.fn(() => {
      Object.defineProperty(document, 'pointerLockElement', {
        configurable: true,
        value: domElement,
      });
      document.dispatchEvent(new Event('pointerlockchange'));
    });
    const exitPointerLock = vi.fn(() => {
      Object.defineProperty(document, 'pointerLockElement', {
        configurable: true,
        value: null,
      });
      document.dispatchEvent(new Event('pointerlockchange'));
    });

    Object.defineProperty(domElement, 'requestPointerLock', {
      configurable: true,
      value: requestPointerLock,
    });
    const prevExit = document.exitPointerLock;
    Object.defineProperty(document, 'exitPointerLock', {
      configurable: true,
      value: exitPointerLock,
    });

    const onPointerLockChange = vi.fn();
    const rig = new CameraRig({
      context: { camera, domElement },
      enableControls: true,
      initialTarget: { x: 0, y: 0.5, z: 0, rotationY: 0 },
      onPointerLockChange,
    });

    expect(requestPointerLock).not.toHaveBeenCalled();

    // Entering OTS requests Pointer Lock
    rig.setMode('third-person', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(requestPointerLock).toHaveBeenCalledTimes(1);
    expect(onPointerLockChange).toHaveBeenLastCalledWith(true);

    // Locked mousemove drives OTS yaw
    const yawBefore = rig.getCameraYaw();
    const moveEvent = new MouseEvent('mousemove');
    Object.defineProperty(moveEvent, 'movementX', { value: 100 });
    Object.defineProperty(moveEvent, 'movementY', { value: 20 });
    document.dispatchEvent(moveEvent);
    rig.update(0.016, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).not.toBeCloseTo(yawBefore, 3);

    // Leaving OTS releases Pointer Lock
    rig.setMode('three-quarter', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    expect(onPointerLockChange).toHaveBeenLastCalledWith(false);

    // Re-entering OTS and unlocking via Esc allows canvas click to re-acquire
    rig.setMode('third-person', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(requestPointerLock).toHaveBeenCalledTimes(2);
    exitPointerLock();
    domElement.dispatchEvent(new MouseEvent('click'));
    expect(requestPointerLock).toHaveBeenCalledTimes(3);

    // Dispose releases Pointer Lock cleanly
    rig.dispose();
    expect(exitPointerLock).toHaveBeenCalledTimes(3);

    Object.defineProperty(document, 'exitPointerLock', {
      configurable: true,
      value: prevExit,
    });
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      value: null,
    });
  });

  it('responds to keyboard arrow events in 3/4 mode and cleans up on dispose', () => {
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    const rig = new CameraRig({
      context: { camera, domElement },
      enableControls: true,
      initialTarget: { x: 0, y: 0.5, z: 0, rotationY: 0 },
    });

    const startYaw = rig.getCameraYaw();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    for (let i = 0; i < 10; i += 1) {
      rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    }
    const turnedYaw = rig.getCameraYaw();
    expect(turnedYaw).toBeLessThan(startYaw);

    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    rig.dispose();

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).toBeCloseTo(turnedYaw, 4);
  });

  it('ignores left-drag when a parent capture listener stops propagation while still allowing right-drag', () => {
    const container = document.createElement('div');
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    container.appendChild(domElement);

    const rig = new CameraRig({
      context: { camera, domElement },
      enableControls: true,
      initialTarget: { x: 0, y: 0.5, z: 0, rotationY: 0 },
    });

    const onPointerDownCapture = (event: PointerEvent): void => {
      if (event.button === 0) {
        event.stopPropagation();
      }
    };
    container.addEventListener('pointerdown', onPointerDownCapture, { capture: true });

    const startYaw = rig.getCameraYaw();

    // Primary button (0) stopped in parent capture phase never reaches CameraRig
    domElement.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 100, clientY: 100, bubbles: true })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, clientX: 250, clientY: 120 })
    );
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).toBeCloseTo(startYaw, 4);

    // Secondary button (2) passes through to CameraRig and orbits normally
    domElement.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 2, button: 2, clientX: 100, clientY: 100, bubbles: true })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 2, clientX: 220, clientY: 100 })
    );
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2 }));
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).not.toBeCloseTo(startYaw, 3);

    container.removeEventListener('pointerdown', onPointerDownCapture, { capture: true });
    rig.dispose();
  });
});
