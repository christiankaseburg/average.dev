import { describe, expect, it } from 'vitest';
import {
  FROSTY_OVERVIEW,
  createCameraPlan,
  overviewDistance,
  overviewFov,
  planFollow,
  planOverview,
} from './cameraMath';

const DEG = Math.PI / 180;

describe('overview camera fitting', () => {
  it('needs more distance on portrait phones than on landscape screens (at the same FOV)', () => {
    const portrait = overviewDistance(0.5, 50, FROSTY_OVERVIEW);
    const landscape = overviewDistance(16 / 9, 50, FROSTY_OVERVIEW);
    expect(portrait).toBeGreaterThan(landscape);
  });

  it('fits the arena width horizontally at the computed distance', () => {
    for (const aspect of [0.46, 0.75, 1, 1.78, 2.2]) {
      const fov = overviewFov(aspect);
      const d = overviewDistance(aspect, fov, FROSTY_OVERVIEW);
      const near = (FROSTY_OVERVIEW.depth / 2) * Math.cos(FROSTY_OVERVIEW.elevationDeg * DEG);
      const halfVisibleWidthAtNearEdge = (d - near) * Math.tan((fov * DEG) / 2) * aspect;
      expect(halfVisibleWidthAtNearEdge * 2).toBeGreaterThanOrEqual(FROSTY_OVERVIEW.width);
    }
  });

  it('places the camera on the +Z side, above the floor, looking at the arena centre', () => {
    const plan = planOverview(1.5, createCameraPlan());
    expect(plan.pz).toBeGreaterThan(0);
    expect(plan.py).toBeGreaterThan(plan.ly);
    expect(plan.lx).toBe(0);
    expect(plan.lz).toBe(0);
    expect(plan.fov).toBe(overviewFov(1.5));
  });
});

describe('follow camera', () => {
  it('sits behind (+Z) and above the target and looks ahead toward -Z', () => {
    const plan = planFollow(0, 0, -30, 16 / 9, createCameraPlan());
    expect(plan.pz).toBeGreaterThan(-30);
    expect(plan.py).toBeGreaterThan(5);
    expect(plan.lz).toBeLessThan(-30);
  });

  it('pulls back and widens FOV for portrait, within limits', () => {
    const wide = planFollow(0, 0, 0, 16 / 9, createCameraPlan());
    const tall = planFollow(0, 0, 0, 0.5, createCameraPlan());
    expect(tall.fov).toBeGreaterThan(wide.fov);
    expect(tall.pz).toBeGreaterThanOrEqual(wide.pz);
    expect(tall.pz).toBeLessThanOrEqual(19);
  });

  it('partially tracks lateral movement', () => {
    const plan = planFollow(4, 0, 0, 1.5, createCameraPlan());
    expect(plan.px).toBeGreaterThan(0);
    expect(plan.px).toBeLessThan(4);
  });
});
