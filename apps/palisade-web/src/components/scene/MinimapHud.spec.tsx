import { ChakraProvider } from '@chakra-ui/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MinimapSnapshot } from '../../engine/core/EngineActions';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';
import { system } from '../../theme/system';
import { MinimapHud } from './MinimapHud';

function createMockEngine(snapshot: MinimapSnapshot): {
  engine: PalisadeEngine;
  getMinimapSnapshot: ReturnType<typeof vi.fn>;
} {
  const getMinimapSnapshot = vi.fn(() => snapshot);
  return {
    engine: { getMinimapSnapshot } as unknown as PalisadeEngine,
    getMinimapSnapshot,
  };
}

const sampleSnapshot: MinimapSnapshot = {
  mapId: 'greek_wilderness',
  mapName: 'Greek Wilderness',
  mapSize: 80,
  cameraYaw: 0,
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
  ],
  npcs: [],
  structures: [],
  resources: [],
};

describe('MinimapHud', () => {
  it('renders expanded by default, polls engine snapshot, and toggles via button and M hotkey', () => {
    vi.useFakeTimers();
    const { engine, getMinimapSnapshot } = createMockEngine(sampleSnapshot);

    render(
      <ChakraProvider value={system}>
        <MinimapHud engine={engine} size={160} />
      </ChakraProvider>
    );

    expect(screen.getByRole('region', { name: 'Minimap' })).toBeInTheDocument();
    expect(screen.getByLabelText('Map radar')).toBeInTheDocument();
    expect(screen.getByText('Greek Wilderness')).toBeInTheDocument();
    expect(getMinimapSnapshot).toHaveBeenCalled();

    const callsBefore = getMinimapSnapshot.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(getMinimapSnapshot.mock.calls.length).toBeGreaterThan(callsBefore);

    // Collapse via button
    fireEvent.click(screen.getByRole('button', { name: 'Collapse minimap' }));
    expect(screen.queryByLabelText('Map radar')).toBeNull();

    // Expand via M hotkey
    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByLabelText('Map radar')).toBeInTheDocument();

    vi.useRealTimers();
  });
});
