import * as THREE from 'three';
import { normalizeYaw } from '@average.dev/palisade-shared';
import { describe, expect, it, vi } from 'vitest';
import { CameraRig } from './CameraRig';
import { ThirdPersonCameraMode } from './ThirdPersonCameraMode';
import { ThreeQuarterCameraMode } from './ThreeQuarterCameraMode';

function createCamera(): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 200);
}

describe('CameraRig and camera modes', () => {
  it('defaults to three-quarter mode, exposes capabilities, and switches cleanly between modes', () => {
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    const rig = new CameraRig({
      context: { camera, domElement },
      enableControls: false,
      initialTarget: { x: 2, y: 0.5, z: -1, rotationY: 0 },
    });

    expect(rig.getModeId()).toBe('three-quarter');
    expect(rig.getCapabilities().showCrosshair).toBe(false);
    expect(rig.getCapabilities().usesPointerLock).toBe(false);
    expect(rig.getCapabilities().getControlsHint({ isPointerLocked: false })).toContain('Arrows');
    expect(rig.getCameraYaw()).toBeCloseTo(Math.PI / 4, 4);
    expect(rig.getMovementContext().facingYawOverride).toBeUndefined();

    rig.setMode('third-person', { x: 2, y: 0.5, z: -1, rotationY: Math.PI / 2 });
    expect(rig.getModeId()).toBe('third-person');
    expect(rig.getCapabilities().showCrosshair).toBe(true);
    expect(rig.getCapabilities().usesPointerLock).toBe(true);
    expect(
      rig.getCapabilities().getControlsHint({ isPointerLocked: true, prefix: 'Playground' })
    ).toContain('Playground · Mouse to look');
    expect(rig.getCameraYaw()).toBeCloseTo(normalizeYaw(Math.PI / 2 + Math.PI), 4);
    expect(rig.getMovementContext().facingYawOverride).toBeCloseTo(Math.PI / 2, 4);

    rig.setMode('free-orbit', { x: 2, y: 0.5, z: -1, rotationY: 0 });
    expect(rig.getModeId()).toBe('free-orbit');
    expect(rig.getCapabilities().showCrosshair).toBe(false);
    expect(rig.getMovementContext().facingYawOverride).toBeUndefined();

    rig.dispose();
  });

  it('follows the player, orbits/tilts with arrows, and clamps zoom in 3/4 mode', () => {
    const camera = createCamera();
    const mode = new ThreeQuarterCameraMode();
    mode.activate({ camera, domElement: null, enableControls: false }, { x: 0, y: 0.5, z: 0, rotationY: 0 });

    const initialYaw = mode.getCameraYaw();
    for (let i = 0; i < 40; i += 1) {
      mode.update(
        0.05,
        { x: 6, y: 0.5, z: -4, rotationY: 0 },
        { arrowLeft: true, wheelDeltaY: -1000 }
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
    mode.activate({ camera, domElement: null, enableControls: false }, { x: 1, y: 0.5, z: 2, rotationY: Math.PI });

    expect(mode.capabilities.usesPointerLock).toBe(true);
    expect(mode.getCameraYaw()).toBeCloseTo(0, 4);
    expect(mode.getAimRotationY()).toBeCloseTo(Math.PI, 4);

    // Arrow keys and drags have no effect on OTS mode
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    mode.update(0.1, { x: 1, y: 0.5, z: 2, rotationY: Math.PI });
    expect(mode.getCameraYaw()).toBeCloseTo(0, 4);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));

    // Unclamped 360° yaw rotation via mouse delta
    mode.update(
      0.016,
      { x: 1, y: 0.5, z: 2, rotationY: Math.PI },
      { pointerLookDeltaX: 500 }
    );
    const expectedYaw = normalizeYaw(-500 * 0.0024);
    expect(mode.getCameraYaw()).toBeCloseTo(expectedYaw, 4);
    expect(mode.getAimRotationY()).toBeCloseTo(normalizeYaw(expectedYaw + Math.PI), 4);

    // Pitch downward heavily stays clamped above ground
    mode.update(
      0.016,
      { x: 1, y: 0.5, z: 2, rotationY: Math.PI },
      { pointerLookDeltaY: -10000 }
    );
    expect(camera.position.y).toBeGreaterThanOrEqual(0.35);

    // Pitch upward heavily does not flip past vertical
    mode.update(
      0.016,
      { x: 1, y: 0.5, z: 2, rotationY: Math.PI },
      { pointerLookDeltaY: 10000 }
    );
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    expect(forward.y).toBeGreaterThan(-0.95);
    expect(forward.y).toBeLessThan(0.95);
  });

  it('acquires, releases, and suspends Pointer Lock cleanly in OTS mode', () => {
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

    // Suspending input (e.g. Build Mode) releases lock and blocks canvas-click re-lock
    rig.setInputSuspended(true);
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    expect(onPointerLockChange).toHaveBeenLastCalledWith(false);
    domElement.dispatchEvent(new MouseEvent('click'));
    expect(requestPointerLock).toHaveBeenCalledTimes(1);

    // Resuming input lets canvas click re-acquire Pointer Lock
    rig.setInputSuspended(false);
    domElement.dispatchEvent(new MouseEvent('click'));
    expect(requestPointerLock).toHaveBeenCalledTimes(2);
    expect(onPointerLockChange).toHaveBeenLastCalledWith(true);

    // Leaving OTS releases Pointer Lock
    rig.setMode('three-quarter', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(exitPointerLock).toHaveBeenCalledTimes(2);
    expect(onPointerLockChange).toHaveBeenLastCalledWith(false);

    // Entering OTS while suspended does not request lock
    rig.setInputSuspended(true);
    rig.setMode('third-person', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(requestPointerLock).toHaveBeenCalledTimes(2);

    rig.dispose();

    Object.defineProperty(document, 'exitPointerLock', {
      configurable: true,
      value: prevExit,
    });
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      value: null,
    });
  });

  it('responds to keyboard arrow events in 3/4 mode and cleans up on deactivate/dispose', () => {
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

    // Primary button (0) stopped in parent capture phase never reaches ThreeQuarterCameraMode
    domElement.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 1,
        button: 0,
        clientX: 100,
        clientY: 100,
        bubbles: true,
      })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, clientX: 250, clientY: 120 })
    );
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).toBeCloseTo(startYaw, 4);

    // Secondary button (2) passes through and orbits normally
    domElement.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 2,
        button: 2,
        clientX: 100,
        clientY: 100,
        bubbles: true,
      })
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

  it('orbits with middle-mouse drag (suppressing autoscroll), ignores 1-finger touch orbit, and zooms/orbits on 2-finger touch', () => {
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    const rig = new CameraRig({
      context: { camera, domElement },
      enableControls: true,
      initialTarget: { x: 0, y: 0.5, z: 0, rotationY: 0 },
    });

    const startYaw = rig.getCameraYaw();
    const midMouseDown = new MouseEvent('mousedown', { button: 1, cancelable: true });
    domElement.dispatchEvent(midMouseDown);
    expect(midMouseDown.defaultPrevented).toBe(true);

    const midPointerDown = new PointerEvent('pointerdown', {
      pointerId: 5,
      pointerType: 'mouse',
      button: 1,
      clientX: 200,
      clientY: 200,
      cancelable: true,
    });
    domElement.dispatchEvent(midPointerDown);
    expect(midPointerDown.defaultPrevented).toBe(true);
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 5,
        pointerType: 'mouse',
        clientX: 300,
        clientY: 200,
      })
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 5, pointerType: 'mouse', button: 1 })
    );
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).not.toBeCloseTo(startYaw, 3);

    // Let middle-mouse orbit damping settle before asserting 1-finger touch does not orbit
    for (let i = 0; i < 40; i += 1) {
      rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    }
    const yawAfterMiddle = rig.getCameraYaw();
    // 1-finger touch must NOT orbit (reserved for tap/hold attack)
    domElement.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: 100,
        clientY: 100,
      })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: 240,
        clientY: 140,
      })
    );
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).toBeCloseTo(yawAfterMiddle, 3);

    // Adding a 2nd finger enables pinch-zoom and midpoint orbit
    const camDistBefore = camera.position.length();
    domElement.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: 340,
        clientY: 140,
      })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: 460,
        clientY: 140,
      })
    );
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCameraYaw()).not.toBeCloseTo(yawAfterMiddle, 3);
    expect(camera.position.length()).toBeLessThan(camDistBefore);

    rig.dispose();
  });

  it('keeps 3/4 camera responsive in Build Mode while suspending FreeOrbit and ThirdPerson modes', () => {
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    const rig = new CameraRig({
      context: { camera, domElement },
      initialMode: 'three-quarter',
      enableControls: true,
      initialTarget: { x: 0, y: 0.5, z: 0, rotationY: 0 },
    });

    // Build mode keeps 3/4 arrow orbit responsive
    expect(rig.getCapabilities().showGroundAimReticle).toBe(true);
    expect(rig.getCapabilities().aimMode).toBe('ground-pointer');
    rig.setBuildModeActive(true);
    const startYaw = rig.getCameraYaw();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    rig.update(0.1, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    expect(rig.getCameraYaw()).toBeGreaterThan(startYaw);

    // ThirdPerson disables ground reticle & uses crosshair aim
    rig.setMode('third-person', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCapabilities().showGroundAimReticle).toBe(false);
    expect(rig.getCapabilities().aimMode).toBe('crosshair');

    // FreeOrbit accepts suspension cleanly without throwing
    rig.setMode('free-orbit', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(rig.getCapabilities().showGroundAimReticle).toBe(false);
    rig.setInputSuspended(true);
    rig.setBuildModeActive(false);
    rig.setInputSuspended(false);

    rig.dispose();
  });

  it('applies damped camera shake impulses and decays trauma cleanly back to zero', () => {
    const camera = createCamera();
    const domElement = document.createElement('canvas');
    const rig = new CameraRig({
      context: { camera, domElement },
      enableControls: false,
      initialTarget: { x: 0, y: 0.5, z: 0, rotationY: 0 },
    });

    rig.update(0.016, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    const basePos = camera.position.clone();

    rig.addShakeImpulse(0.6);
    expect(rig.getShakeTrauma()).toBeCloseTo(0.6, 3);
    rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    expect(camera.position.distanceTo(basePos)).toBeGreaterThan(0);

    for (let i = 0; i < 30; i += 1) {
      rig.update(0.05, { x: 0, y: 0.5, z: 0, rotationY: 0 });
    }
    expect(rig.getShakeTrauma()).toBe(0);
    rig.dispose();
  });
});
