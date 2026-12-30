import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  CORE_STRUCTURES,
  PLAYER_BUILDABLE_STRUCTURES,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import type { GameEngine } from '../../engine/core/GameEngine';
import { useBuildMode } from './useBuildMode';

function createMockEngine(container: HTMLElement, canvas: HTMLCanvasElement) {
  let cursor = { x: 0.2, z: 0.2 };
  let pickedStructureId: string | null = null;
  const dispatch = vi.fn();
  const engine = {
    getCanvasElement: () => canvas,
    getContainerElement: () => container,
    screenToGroundPoint: vi.fn(() => cursor),
    screenToStructureId: vi.fn(() => pickedStructureId),
    dispatch,
  } as unknown as GameEngine;

  return {
    engine,
    dispatch,
    setCursor: (next: { x: number; z: number }) => {
      cursor = next;
    },
    setPickedStructureId: (id: string | null) => {
      pickedStructureId = id;
    },
  };
}

const sampleStructures: StructureSnapshot[] = [
  {
    id: 'struct_1',
    structureId: 'wall',
    x: 0.5,
    y: 0,
    z: 0.5,
    rotationY: 0,
    ownerSessionId: 'p1',
    createdAt: 1,
  },
  {
    id: 'struct_2',
    structureId: 'wood_wall',
    x: 1.5,
    y: 0,
    z: 0.5,
    rotationY: 0,
    ownerSessionId: 'p2',
    createdAt: 2,
  },
];

describe('useBuildMode', () => {
  it('toggles with B, suspends camera input, rotates with R, ignores editable inputs, and exits with Escape', () => {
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

    // Pressing B enters build mode in Select/Edit view initially (no forced blueprint)
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    });
    expect(result.current.isBuildMode).toBe(true);
    expect(result.current.selectedStructureId).toBeNull();
    expect(mock.dispatch).toHaveBeenCalledWith({
      type: 'build/inputModeChanged',
      active: true,
    });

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
    expect(mock.dispatch).toHaveBeenCalledWith({
      type: 'build/inputModeChanged',
      active: false,
    });
  });

  it('intercepts left-click pointerdown/click in capture phase while placing and supports wall drags', () => {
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
      result.current.selectStructure('wall');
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

    expect(canvasPointerDown).not.toHaveBeenCalled();
    expect(canvasClick).not.toHaveBeenCalled();

    expect(onPlaceStructures).toHaveBeenCalledTimes(1);
    expect(onPlaceStructures).toHaveBeenCalledWith([
      { structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 },
      { structureId: 'wall', x: 1.5, z: 0.5, rotationY: 0 },
      { structureId: 'wall', x: 2.5, z: 0.5, rotationY: 0 },
    ]);

    // Right-click while blueprint is armed jumps back to Select/Edit view
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 2, bubbles: true }));
    });
    expect(result.current.isBuildMode).toBe(true);
    expect(result.current.selectedStructureId).toBeNull();

    // Toggling off and back on after deselecting stays unselected (null)
    act(() => {
      result.current.toggleBuildMode();
    });
    act(() => {
      result.current.toggleBuildMode();
    });
    expect(result.current.selectedStructureId).toBeNull();
  });

  it('calls onPlacementBlocked when attempting to build on an occupied space', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const mock = createMockEngine(container, canvas);
    const onPlaceStructures = vi.fn();
    const onPlacementBlocked = vi.fn();

    const { result } = renderHook(() =>
      useBuildMode({
        catalog: CORE_STRUCTURES,
        structures: sampleStructures,
        engine: mock.engine,
        onPlaceStructures,
        onPlacementBlocked,
      })
    );

    act(() => {
      result.current.toggleBuildMode();
    });
    act(() => {
      result.current.selectStructure('wall');
    });

    act(() => {
      // Overlaps sampleStructures[0] at (0.5, 0.5)
      mock.setCursor({ x: 0.4, z: 0.4 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      window.dispatchEvent(new MouseEvent('pointerup', { button: 0 }));
    });

    expect(onPlaceStructures).not.toHaveBeenCalled();
    expect(onPlacementBlocked).toHaveBeenCalledWith(
      'Cannot build here: space is blocked, outside your sector, or insufficient gold.'
    );
  });

  it('supports hovering, selecting, Delete key, and quick right-click delete when no blueprint is selected', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const canvasClick = vi.fn();
    canvas.addEventListener('click', canvasClick);

    const mock = createMockEngine(container, canvas);
    const onRemoveStructure = vi.fn();

    const { result } = renderHook(() =>
      useBuildMode({
        catalog: CORE_STRUCTURES,
        structures: sampleStructures,
        engine: mock.engine,
        localSessionId: 'p1',
        onPlaceStructures: vi.fn(),
        onRemoveStructure,
      })
    );

    act(() => {
      result.current.toggleBuildMode();
      result.current.selectStructure(null);
    });

    // Clicking canvas even with no blueprint selected must still stop propagation
    act(() => {
      mock.setPickedStructureId('struct_1');
      canvas.dispatchEvent(new MouseEvent('pointermove'));
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      canvas.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true }));
    });
    expect(canvasClick).not.toHaveBeenCalled();
    expect(mock.dispatch).toHaveBeenCalledWith({
      type: 'build/structureHovered',
      structureId: 'struct_1',
    });
    expect(result.current.selectedPlacedStructureId).toBe('struct_1');
    expect(result.current.canDeleteSelectedStructure).toBe(true);

    // Delete key removes owned selected structure
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Delete' }));
    });
    expect(onRemoveStructure).toHaveBeenCalledWith('struct_1');
    expect(result.current.selectedPlacedStructureId).toBeNull();

    // Selecting another player's structure disables deletion
    act(() => {
      mock.setPickedStructureId('struct_2');
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
    });
    expect(result.current.selectedPlacedStructureId).toBe('struct_2');
    expect(result.current.canDeleteSelectedStructure).toBe(false);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Delete' }));
    });
    expect(onRemoveStructure).toHaveBeenCalledTimes(1);

    // Right-drag (> 5px) does NOT delete or exit build mode
    act(() => {
      mock.setPickedStructureId('struct_1');
      canvas.dispatchEvent(
        new MouseEvent('pointerdown', { button: 2, clientX: 100, clientY: 100, bubbles: true })
      );
      window.dispatchEvent(
        new MouseEvent('pointerup', { button: 2, clientX: 140, clientY: 100 })
      );
    });
    expect(onRemoveStructure).toHaveBeenCalledTimes(1);
    expect(result.current.isBuildMode).toBe(true);

    // Quick right-click (<= 5px) on a structure removes it and stays in build mode
    act(() => {
      mock.setPickedStructureId('struct_1');
      canvas.dispatchEvent(
        new MouseEvent('pointerdown', { button: 2, clientX: 100, clientY: 100, bubbles: true })
      );
      window.dispatchEvent(
        new MouseEvent('pointerup', { button: 2, clientX: 102, clientY: 101 })
      );
    });
    expect(onRemoveStructure).toHaveBeenLastCalledWith('struct_1');
    expect(result.current.isBuildMode).toBe(true);

    // Quick right-click on empty ground exits build mode
    act(() => {
      mock.setPickedStructureId(null);
      canvas.dispatchEvent(
        new MouseEvent('pointerdown', { button: 2, clientX: 100, clientY: 100, bubbles: true })
      );
      window.dispatchEvent(
        new MouseEvent('pointerup', { button: 2, clientX: 100, clientY: 100 })
      );
    });
    expect(result.current.isBuildMode).toBe(false);
  });

  it('previews corner connections on L-drags, toggles Shift+drag box mode live, and anchors on existing walls', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const mock = createMockEngine(container, canvas);
    const onPlaceStructures = vi.fn();
    const onPlacementBlocked = vi.fn();

    const getLastPreview = () => {
      const calls = mock.dispatch.mock.calls.filter(
        ([action]) => action.type === 'build/previewUpdated' && action.preview !== null
      );
      return calls[calls.length - 1]?.[0].preview;
    };

    const { result } = renderHook(() =>
      useBuildMode({
        catalog: CORE_STRUCTURES,
        structures: [{ ...sampleStructures[0], x: 0.5, z: 0.5 }],
        engine: mock.engine,
        onPlaceStructures,
        onPlacementBlocked,
      })
    );

    act(() => {
      result.current.toggleBuildMode();
    });
    act(() => {
      result.current.selectStructure('wall');
    });

    // Start drag on existing wall (0.5, 0.5) and drag to (3.5, 2.5)
    act(() => {
      mock.setCursor({ x: 0.2, z: 0.2 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      mock.setCursor({ x: 3.2, z: 2.2 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
    });

    const lPreview = getLastPreview();
    expect(lPreview.placements).toHaveLength(6);
    expect(lPreview.placements[0].status).toBe('existing_anchor');
    expect(lPreview.placements[0].wallConnection?.shape).toBe('end');
    expect(lPreview.placements[3].wallConnection?.shape).toBe('corner');

    // Holding Shift mid-drag switches preview live to 4×3 rectangular wall box (10 cells, 4 corners)
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
    });
    const boxPreview = getLastPreview();
    expect(boxPreview.placements).toHaveLength(10);
    expect(boxPreview.placements[0].status).toBe('existing_anchor');
    expect(boxPreview.placements[0].wallConnection?.shape).toBe('corner');
    const cornerCount = boxPreview.placements.filter(
      (p: { wallConnection?: { shape: string } }) => p.wallConnection?.shape === 'corner'
    ).length;
    expect(cornerCount).toBe(4);

    // Releasing submits only the 9 new cells and does NOT emit onPlacementBlocked
    act(() => {
      window.dispatchEvent(new MouseEvent('pointerup', { button: 0 }));
    });
    expect(onPlacementBlocked).not.toHaveBeenCalled();
    expect(onPlaceStructures).toHaveBeenCalledTimes(1);
    expect(onPlaceStructures.mock.calls[0][0]).toHaveLength(9);

    // Release Shift and verify preview returns to single L-line drag on next drag
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift' }));
      mock.setCursor({ x: 5.2, z: 5.2 });
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      mock.setCursor({ x: 7.2, z: 6.2 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
    });
    expect(getLastPreview().placements).toHaveLength(4);

    // Verify Wood Wall Shift+drag 4×3 box builds 10 connected wood_wall segments
    act(() => {
      result.current.selectStructure('wood_wall');
      mock.setCursor({ x: 0.2, z: 0.2 });
      canvas.dispatchEvent(
        new MouseEvent('pointerdown', { button: 0, bubbles: true, shiftKey: true })
      );
      mock.setCursor({ x: 3.2, z: 2.2 });
      canvas.dispatchEvent(new MouseEvent('pointermove', { shiftKey: true }));
    });
    const woodBox = getLastPreview();
    expect(woodBox.placements).toHaveLength(10);
    expect(
      woodBox.placements.every(
        (p: { structure?: { id: string } }) => p.structure?.id === 'wood_wall'
      )
    ).toBe(true);
    expect(
      woodBox.placements.filter(
        (p: { wallConnection?: { shape: string } }) => p.wallConnection?.shape === 'corner'
      )
    ).toHaveLength(4);
  });

  it('blocks build previews and placement over the non-buildable 3x3 medieval_keep while keeping palette restricted', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const mock = createMockEngine(container, canvas);
    const onPlaceStructures = vi.fn();
    const onPlacementBlocked = vi.fn();

    const structuresWithKeep: StructureSnapshot[] = [
      {
        id: 'keep_1',
        structureId: 'medieval_keep',
        x: 0.5,
        y: 0,
        z: 0.5,
        rotationY: 0,
        ownerSessionId: 'system',
        createdAt: 1,
      },
    ];

    const { result } = renderHook(() =>
      useBuildMode({
        catalog: PLAYER_BUILDABLE_STRUCTURES,
        structures: structuresWithKeep,
        engine: mock.engine,
        mapSize: 80,
        enabled: true,
        onPlaceStructures,
        onPlacementBlocked,
      })
    );

    const getLastPreview = () => {
      for (let i = mock.dispatch.mock.calls.length - 1; i >= 0; i -= 1) {
        const action = mock.dispatch.mock.calls[i][0];
        if (action.type === 'build/previewUpdated' && action.preview) {
          return action.preview;
        }
      }
      throw new Error('Expected build/previewUpdated action');
    };

    act(() => {
      result.current.toggleBuildMode();
    });
    act(() => {
      result.current.selectStructure('wood_wall');
    });
    act(() => {
      mock.setCursor({ x: -0.5, z: -0.5 }); // north-west cell of Keep [-1, 2) x [-1, 2)
      canvas.dispatchEvent(new MouseEvent('pointermove'));
    });

    expect(getLastPreview().placements[0]).toMatchObject({
      x: -0.5,
      z: -0.5,
      isValid: false,
      status: 'blocked',
    });

    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      window.dispatchEvent(new MouseEvent('pointerup', { button: 0 }));
    });
    expect(onPlaceStructures).not.toHaveBeenCalled();
    expect(onPlacementBlocked).toHaveBeenCalledTimes(1);

    // Selecting medieval_keep remains disallowed in player Build Mode
    act(() => {
      result.current.selectStructure('medieval_keep');
    });
    expect(result.current.selectedStructureId).toBe('wood_wall');

    // Cell flush outside the 3x3 Keep is valid
    act(() => {
      mock.setCursor({ x: 2.5, z: 0.5 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
    });
    expect(getLastPreview().placements[0]).toMatchObject({
      x: 2.5,
      z: 0.5,
      isValid: true,
      status: 'valid',
    });
  });

  it('remembers exact last blueprint selection and stays unselected when deselected before exiting', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const mock = createMockEngine(container, canvas);
    const onPlaceStructures = vi.fn();

    const { result } = renderHook(() =>
      useBuildMode({
        catalog: PLAYER_BUILDABLE_STRUCTURES,
        structures: [],
        engine: mock.engine,
        mapSize: 80,
        enabled: true,
        onPlaceStructures,
      })
    );

    // First open starts unselected
    act(() => {
      result.current.toggleBuildMode();
    });
    expect(result.current.selectedStructureId).toBeNull();

    // Selecting a blueprint and placing it remembers it across close/reopen
    act(() => {
      result.current.selectStructure('wood_tower');
    });
    act(() => {
      mock.setCursor({ x: 4.5, z: 4.5 });
      canvas.dispatchEvent(new MouseEvent('pointermove'));
      canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      window.dispatchEvent(new MouseEvent('pointerup', { button: 0 }));
    });
    act(() => {
      result.current.exitBuildMode();
    });
    act(() => {
      result.current.toggleBuildMode();
    });
    expect(result.current.selectedStructureId).toBe('wood_tower');

    // Deselecting and exiting must stay unselected on reopen (not auto-select wood_tower!)
    act(() => {
      result.current.deselectBlueprint();
    });
    expect(result.current.selectedStructureId).toBeNull();
    act(() => {
      result.current.exitBuildMode();
    });
    act(() => {
      result.current.toggleBuildMode();
    });
    expect(result.current.selectedStructureId).toBeNull();
  });
});
