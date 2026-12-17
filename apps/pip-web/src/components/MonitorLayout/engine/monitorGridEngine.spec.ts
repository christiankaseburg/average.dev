import { describe, expect, it } from 'vitest';
import { MonitorInfo, OverlayRect, PinnedCard, WindowInfo } from '@average.dev/pip-client';
import {
  buildMonitorGridScene,
  clampCardToMonitors,
  clampGridZoom,
  computeViewportTransform,
  insetRect,
  stageDeltaToWorld,
  worldToStageRect,
  zoomAtStagePoint,
} from './monitorGridEngine';

const DUAL_MONITORS: MonitorInfo[] = [
  new MonitorInfo({
    deviceName: '\\\\.\\DISPLAY2',
    bounds: new OverlayRect({ x: -1920, y: 0, width: 1920, height: 1080 }),
    workArea: new OverlayRect({ x: -1920, y: 0, width: 1920, height: 1040 }),
    isPrimary: false,
  }),
  new MonitorInfo({
    deviceName: '\\\\.\\DISPLAY1',
    bounds: new OverlayRect({ x: 0, y: 0, width: 1920, height: 1080 }),
    workArea: new OverlayRect({ x: 0, y: 0, width: 1920, height: 1040 }),
    isPrimary: true,
  }),
];

describe('monitorGridEngine', () => {
  it('computes safeArea padding rects and clamps dragged cards inside monitors', () => {
    const cards = [
      new PinnedCard({
        id: 'pin-1',
        targetWindow: new WindowInfo({ windowId: 1, title: 'RuneLite', processName: 'RuneLite.exe' }),
        cardVisible: true,
        cardRect: new OverlayRect({ x: 20, y: 20, width: 380, height: 220 }),
      }),
    ];

    const scene = buildMonitorGridScene(DUAL_MONITORS, cards, 24, true, 'pin-1', '');
    expect(scene.worldBounds).toEqual({ x: -1920, y: 0, width: 3840, height: 1080 });
    expect(scene.monitors[1].safeArea).toEqual({ x: 24, y: 24, width: 1872, height: 992 });

    // Attempting to drag above/right outside Monitor 1 clamps strictly inside its safeArea.
    const clampedTopRight = clampCardToMonitors(
      { x: 2100, y: -200, width: 380, height: 220 },
      scene,
    );
    expect(clampedTopRight.x).toBe(24 + 1872 - 380);
    expect(clampedTopRight.y).toBe(24);

    // Dragging across to Monitor 2 (-1920..0) transfers and clamps inside Monitor 2 safeArea.
    const clampedLeftMonitor = clampCardToMonitors(
      { x: -2200, y: 900, width: 380, height: 220 },
      scene,
    );
    expect(clampedLeftMonitor.x).toBe(-1920 + 24);
    expect(clampedLeftMonitor.y).toBe(24 + 992 - 220);

    // When snap is disabled, clamp allows up to full workArea edge (0 margin).
    const noSnapScene = buildMonitorGridScene(DUAL_MONITORS, cards, 24, false, 'pin-1', '');
    expect(noSnapScene.snapMarginPx).toBe(0);
    const clampedNoSnap = clampCardToMonitors(
      { x: -10, y: -20, width: 380, height: 220 },
      noSnapScene,
    );
    expect(clampedNoSnap.x).toBe(0);
    expect(clampedNoSnap.y).toBe(0);
  });

  it('supports zoom-to-point transforms and world/stage coordinate projections', () => {
    const scene = buildMonitorGridScene(DUAL_MONITORS, [], 16, true, '', '');
    const t1 = computeViewportTransform(scene.worldBounds, { width: 800, height: 220 }, 1, { x: 0, y: 0 });
    expect(t1.scale).toBeCloseTo((220 - 32) / 1080, 4);

    // Panning works freely even at 100% zoom.
    const pannedAtBase = computeViewportTransform(
      scene.worldBounds,
      { width: 800, height: 220 },
      1,
      { x: 120, y: -60 },
    );
    expect(pannedAtBase.panX).toBe(120);
    expect(pannedAtBase.panY).toBe(-60);

    const anchor = { x: 600, y: 110 };
    const zoomed = zoomAtStagePoint(t1, 2.0, anchor, scene.worldBounds);
    expect(zoomed.zoom).toBe(2.0);
    expect(clampGridZoom(10)).toBe(3.0);

    const t2 = computeViewportTransform(scene.worldBounds, { width: 800, height: 220 }, zoomed.zoom, zoomed.pan);
    const monStage = worldToStageRect(scene.monitors[1].bounds, t2);
    expect(monStage.width).toBeCloseTo(1920 * t2.scale, 2);

    const delta = stageDeltaToWorld(20, -10, t2);
    expect(delta.x).toBeCloseTo(20 / t2.scale, 3);
    expect(delta.y).toBeCloseTo(-10 / t2.scale, 3);

    expect(insetRect({ x: 0, y: 0, width: 40, height: 40 }, 100).width).toBe(1);
  });
});
