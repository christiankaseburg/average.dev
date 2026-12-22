import { beforeEach, describe, expect, it } from 'vitest';
import type { PlacedStructureSnapshot } from '@average.dev/barrowfolk-shared';
import { computeOrbitCameraPose, computeOtsCameraPose } from './cameraMath';
import {
  DEFAULT_CAMERA_PERSPECTIVE,
  ISOMETRIC_ELEVATION_RAD,
  OTS_CAMERA_PARAMS,
  PERSPECTIVE_STORAGE_KEY,
  cyclePerspective,
  loadSavedPerspective,
  savePerspective,
} from './perspectiveConfig';

describe('perspectiveConfig', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('cycles through isometric -> arpg -> ots -> isometric', () => {
    expect(cyclePerspective('isometric')).toBe('arpg');
    expect(cyclePerspective('arpg')).toBe('ots');
    expect(cyclePerspective('ots')).toBe('isometric');
  });

  it('defaults to isometric when storage is empty or invalid and persists valid selections', () => {
    expect(loadSavedPerspective()).toBe(DEFAULT_CAMERA_PERSPECTIVE);

    window.localStorage.setItem(PERSPECTIVE_STORAGE_KEY, 'invalid-view');
    expect(loadSavedPerspective()).toBe('isometric');

    savePerspective('ots');
    expect(loadSavedPerspective()).toBe('ots');

    savePerspective('arpg');
    expect(loadSavedPerspective()).toBe('arpg');
  });
});

describe('cameraMath', () => {
  it('computes orbit camera pose matching existing isometric geometry', () => {
    const pose = computeOrbitCameraPose({
      px: 2,
      py: 0,
      pz: -3,
      yaw: 0,
      distance: 20,
      pitch: ISOMETRIC_ELEVATION_RAD,
    });

    expect(pose.lookAt).toEqual([2, 0.6, -3]);
    expect(pose.pos[0]).toBeCloseTo(2);
    expect(pose.pos[1]).toBeCloseTo(0.6 + 20 * Math.sin(ISOMETRIC_ELEVATION_RAD));
    expect(pose.pos[2]).toBeCloseTo(-3 + 20 * Math.cos(ISOMETRIC_ELEVATION_RAD));
  });

  it('computes OTS shoulder offset with left/right symmetry and pitch orientation', () => {
    const rightPose = computeOtsCameraPose({
      px: 0,
      py: 0,
      pz: 0,
      yaw: 0,
      pitch: 0.2,
      distance: 4.4,
      shoulderSide: 1,
      arenaSize: 60,
    });
    const leftPose = computeOtsCameraPose({
      px: 0,
      py: 0,
      pz: 0,
      yaw: 0,
      pitch: 0.2,
      distance: 4.4,
      shoulderSide: -1,
      arenaSize: 60,
    });

    expect(rightPose.pos[0]).toBeCloseTo(OTS_CAMERA_PARAMS.shoulderOffset);
    expect(leftPose.pos[0]).toBeCloseTo(-OTS_CAMERA_PARAMS.shoulderOffset);
    expect(rightPose.pos[2]).toBeGreaterThan(0);
    expect(rightPose.lookAt[2]).toBeLessThan(0);
    expect(rightPose.pos[1]).toBeGreaterThan(OTS_CAMERA_PARAMS.shoulderHeight);
    expect(rightPose.lookAt[1]).toBeLessThan(OTS_CAMERA_PARAMS.shoulderHeight);
  });

  it('pulls OTS camera inward against arena boundaries and blocking structures', () => {
    const wallClamped = computeOtsCameraPose({
      px: 0,
      py: 0,
      pz: 29,
      yaw: 0,
      pitch: 0.1,
      distance: 4.4,
      shoulderSide: 1,
      arenaSize: 60,
    });
    expect(wallClamped.clampedDistance).toBeLessThan(4.4);
    expect(wallClamped.pos[2]).toBeLessThanOrEqual(30);

    const wall: PlacedStructureSnapshot = {
      id: 'wall-1',
      buildableId: 'limestone_wall',
      x: 0,
      y: 0,
      z: 2.2,
      rotationY: 0,
      ownerSessionId: 'p-1',
      createdAt: 1,
      health: 200,
      maxHealth: 200,
    };

    const structureClamped = computeOtsCameraPose({
      px: 0,
      py: 0,
      pz: 0,
      yaw: 0,
      pitch: 0.1,
      distance: 4.4,
      shoulderSide: 1,
      arenaSize: 60,
      structures: [wall],
    });
    expect(structureClamped.clampedDistance).toBeLessThan(4.4);
    expect(structureClamped.clampedDistance).toBeGreaterThanOrEqual(
      OTS_CAMERA_PARAMS.minDistance
    );
  });
});
