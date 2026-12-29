import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PalisadeEngine } from '../engine/core/PalisadeEngine';
import { useViewportController } from './ViewportContext';

describe('useViewportController pre-mount buffering', () => {
  it('buffers npcs, projectiles, and ui/inputSuspendedSet until engine attaches', () => {
    const { result } = renderHook(() => useViewportController());

    const npc = {
      id: 'npc_1',
      name: 'Goblin Raider',
      kind: 'npc' as const,
      archetypeId: 'npc_raider_goblin',
      role: 'attacker' as const,
      action: 'idle' as const,
      x: 5,
      y: 0.5,
      z: 5,
      rotationY: 0,
      hp: 40,
      maxHp: 40,
      alive: true,
    };
    const proj = {
      id: 'proj_1',
      definitionId: 'wood_arrow',
      ownerId: 'p1',
      x: 1,
      y: 1,
      z: 1,
      vx: 0,
      vy: 0,
      vz: 20,
      createdAtMs: 100,
    };

    act(() => {
      result.current.dispatch({ type: 'world/npcsSynced', npcs: [npc] });
      result.current.dispatch({ type: 'world/projectilesSynced', projectiles: [proj] });
      result.current.dispatch({ type: 'ui/inputSuspendedSet', suspended: true });
    });

    const initial = result.current.getInitialEngineState();
    expect(initial.npcs).toEqual([npc]);
    expect(initial.projectiles).toEqual([proj]);

    const cachedUiSnapshot = {
      cameraMode: 'three-quarter' as const,
      isPointerLocked: false,
      cameraCapabilities: {
        showCrosshair: false,
        usesPointerLock: false,
        getControlsHint: () => '',
      },
    };
    const mockEngine = {
      dispatch: vi.fn(),
      subscribeUi: vi.fn(() => () => undefined),
      getUiSnapshot: vi.fn(() => cachedUiSnapshot),
    } as unknown as PalisadeEngine;

    act(() => {
      result.current.attachEngine(mockEngine);
    });

    expect(mockEngine.dispatch).toHaveBeenCalledWith({
      type: 'ui/inputSuspendedSet',
      suspended: true,
    });
  });
});
