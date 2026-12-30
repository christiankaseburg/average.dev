import { describe, expect, it, vi } from 'vitest';
import type { MinimapSnapshot } from '../core/EngineActions';
import { MinimapRenderer, worldToMinimapPoint } from './MinimapRenderer';

function createMockContext2D() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe('MinimapRenderer', () => {
  it('maps world XZ coordinates onto canvas XY with -Z north at top and +X east at right', () => {
    expect(worldToMinimapPoint(0, 0, 80, 160)).toEqual({ x: 80, y: 80 });
    expect(worldToMinimapPoint(0, -40, 80, 160)).toEqual({ x: 80, y: 0 });
    expect(worldToMinimapPoint(40, 0, 80, 160)).toEqual({ x: 160, y: 80 });
    expect(worldToMinimapPoint(-40, 40, 80, 160)).toEqual({ x: 0, y: 160 });
    // Clamps coordinates beyond playable bounds
    expect(worldToMinimapPoint(120, -90, 80, 160)).toEqual({ x: 160, y: 0 });
  });

  it('draws terrain cache, players, structures, NPCs, resources, and compass without throwing', () => {
    const renderer = new MinimapRenderer();
    const ctx = createMockContext2D();
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx);

    const snapshot: MinimapSnapshot = {
      mapId: 'greek_wilderness',
      mapName: 'Greek Wilderness',
      mapSize: 80,
      cameraYaw: Math.PI / 4,
      players: [
        {
          sessionId: 'local',
          x: 0,
          z: 0,
          rotationY: 0,
          color: '#2F855A',
          alive: true,
          isLocal: true,
        },
        {
          sessionId: 'remote',
          x: 10,
          z: -12,
          rotationY: 1,
          color: '#D69E2E',
          alive: true,
          isLocal: false,
        },
        {
          sessionId: 'downed',
          x: -8,
          z: 6,
          rotationY: 0,
          color: '#C53030',
          alive: false,
          isLocal: false,
        },
      ],
      npcs: [{ id: 'n1', x: 20, z: 20, alive: true }],
      structures: [
        { id: 's1', x: 2.5, z: 2.5, rotationY: 0, widthCells: 1, depthCells: 1 },
      ],
      resources: [
        { id: 'r1', resourceType: 'wood', x: -14, z: -10, depleted: false },
        { id: 'r2', resourceType: 'stone', x: 14, z: 10, depleted: true },
      ],
    };

    renderer.render(canvas, snapshot, 160);
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(ctx.fillText).toHaveBeenCalledWith('N', 80, 4);
    expect(ctx.arc).toHaveBeenCalled();
    expect(ctx.fillRect).toHaveBeenCalled();

    // Switching mapId rebuilds cache cleanly
    renderer.render(canvas, { ...snapshot, mapId: 'uv_playground', mapSize: 32 }, 160);
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    renderer.dispose();
  });

  it('updates view cone orientation with player facing in three-quarter camera mode', () => {
    const renderer = new MinimapRenderer();
    const ctx = createMockContext2D();
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx);

    const makeSnap = (rotationY: number): MinimapSnapshot => ({
      mapId: 'quadrant_citadel',
      mapName: 'Quadrant Citadel',
      mapSize: 104,
      cameraYaw: 0,
      cameraMode: 'three-quarter',
      players: [
        {
          sessionId: 'local',
          x: 0,
          z: -18,
          rotationY,
          color: '#38BDF8',
          alive: true,
          isLocal: true,
        },
      ],
      npcs: [],
      structures: [],
      resources: [],
    });

    renderer.render(canvas, makeSnap(0), 160);
    const coneCallA = (ctx.arc as ReturnType<typeof vi.fn>).mock.calls.find(
      (c) => c[2] === 22
    );
    expect(coneCallA).toBeDefined();

    (ctx.arc as ReturnType<typeof vi.fn>).mockClear();
    renderer.render(canvas, makeSnap(Math.PI / 2), 160);
    const coneCallB = (ctx.arc as ReturnType<typeof vi.fn>).mock.calls.find(
      (c) => c[2] === 22
    );
    expect(coneCallB).toBeDefined();
    expect(coneCallB![3]).not.toBeCloseTo(coneCallA![3], 2);
    renderer.dispose();
  });
});
