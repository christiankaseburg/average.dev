import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraRig } from '../camera/CameraRig';
import { AimController } from './AimController';

describe('AimController', () => {
  it('caches canvas rect until invalidateRect() and computes ground vs crosshair aim', () => {
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
    camera.position.set(0, 10, 10);
    camera.lookAt(0, 0, 0);

    const canvas = document.createElement('canvas');
    const getRectSpy = vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 800,
      height: 600,
      right: 800,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const controller = new AimController(camera, canvas);
    const rig = new CameraRig({
      context: { camera, domElement: canvas },
      initialMode: 'three-quarter',
      enableControls: false,
    });

    expect(controller.screenToGroundPoint(400, 300)).not.toBeNull();
    expect(controller.screenToGroundPoint(420, 310)).not.toBeNull();
    expect(getRectSpy).toHaveBeenCalledTimes(1);

    controller.invalidateRect();
    expect(controller.screenToGroundPoint(400, 300)).not.toBeNull();
    expect(getRectSpy).toHaveBeenCalledTimes(2);

    // Crosshair aim mode ignores pointer ground projection
    rig.setMode('third-person', { x: 0, y: 0.5, z: 0, rotationY: 0 });
    const crosshairAim = controller.computeAim(rig, {
      sessionId: 'local',
      name: 'Hero',
      color: '#fff',
      x: 0,
      y: 0.5,
      z: 0,
      rotationY: 0,
      isLocal: true,
    });
    expect(crosshairAim.aimPoint).toBeNull();

    controller.updateReticle(rig, false);
    expect(controller.getReticleState().visible).toBe(false);

    controller.dispose();
    rig.dispose();
  });
});
