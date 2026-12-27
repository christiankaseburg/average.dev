import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CORE_STRUCTURES } from '@average.dev/palisade-shared';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';
import { useBuildMode } from './useBuildMode';

function createMockEngine(container: HTMLElement, canvas: HTMLCanvasElement) {
  let cursor = { x: 0.2, z: 0.2 };
  const setBuildPreview = vi.fn();
  const exitPointerLock = vi.fn();
  const engine = {
    getCanvasElement: () => canvas,
    getContainerElement: () => container,
    screenToGroundPoint: vi.fn(() => cursor),
    setBuildPreview,
    exitPointerLock,
  } as unknown as PalisadeEngine;

  return {
    engine,
    setCursor: (next: { x: number; z: number }) => {
      cursor = next;
    },
    setBuildPreview,
    exitPointerLock,
  };
}

describe('useBuildMode', () => {
  it('toggles with B, releases pointer lock, rotates with R, ignores editable inputs, and exits with Escape', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const mock = createMockEngine(container, canvas);
    const onPlaceStructures = vi.fn();

    const { result } = renderHook(() =>
      useBuildMode({
        catalog: CORE_STRUCTURES,
        structures: [],
        engine: mock.engine,
        onPlaceStructures,
      })
    );

    expect(result.current.isBuildMode).toBe(false);

    // Editable input ignores B shortcut
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', bubbles: true }));
    });
    expect(result.current.isBuildMode).toBe(false);
    document.body.removeChild(input);

    // Pressing B enters build mode, auto-selects Wall, and exits pointer lock
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    });
    expect(result.current.isBuildMode).toBe(true);
    expect(result.current.selectedStructureId).toBe('wall');
    expect(mock.exitPointerLock).toHaveBeenCalledTimes(1);

    // Pressing R rotates +90 degrees
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
    });
    expect(result.current.rotationDeg).toBe(90);

    // Pressing Escape exits build mode
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    });
    expect(result.current.isBuildMode).toBe(false);
  });

  it('intercepts left-click pointerdown/click in capture phase before reaching canvas while letting right-click exit', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const canvasPointerDown = vi.fn();
    const canvasClick = vi.fn();
    canvas.addEventListener('pointerdown', canvasPointerDown);
    canvas.addEventListener('click', canvasClick);

    const mock = createMockEngine(container, canvas);
    const onPlaceStructures = vi.fn();

    const { result } = renderHook(() =>
      useBuildMode({
        catalog: CORE_STRUCTURES,
        structures: [],
        engine: mock.engine,
        onPlaceStructures,
      })
    );

    act(() => {
      result.current.toggleBuildMode();
    });

    act(() => {
      mock.setCursor({ x: 0.2, z: 0.2 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      canvas.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true }));

      mock.setCursor({ x: 2.2, z: 0.2 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
      window.dispatchEvent(new MouseEvent('pointerup', { button: 0 }));
    });

    // CameraRig-style listeners on <canvas> must never receive left-click pointerdown or click
    expect(canvasPointerDown).not.toHaveBeenCalled();
    expect(canvasClick).not.toHaveBeenCalled();

    expect(onPlaceStructures).toHaveBeenCalledTimes(1);
    expect(onPlaceStructures).toHaveBeenCalledWith([
      { structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 },
      { structureId: 'wall', x: 1.5, z: 0.5, rotationY: 0 },
      { structureId: 'wall', x: 2.5, z: 0.5, rotationY: 0 },
    ]);

    // Right-click while idle reaches canvas and exits build mode
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 2, bubbles: true }));
    });
    expect(canvasPointerDown).toHaveBeenCalledTimes(1);
    expect(result.current.isBuildMode).toBe(false);
  });
});
