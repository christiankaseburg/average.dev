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
  it('renders circular radar with ping, menu/reset rim buttons, and toggles via button and M hotkey', () => {
    vi.useFakeTimers();
    const { engine, getMinimapSnapshot } = createMockEngine(sampleSnapshot);
    const onOpenPauseMenu = vi.fn();
    const onResetCamera = vi.fn();

    render(
      <ChakraProvider value={system}>
        <MinimapHud
          connectionQuality="good"
          engine={engine}
          pingMs={24}
          size={140}
          onOpenPauseMenu={onOpenPauseMenu}
          onResetCamera={onResetCamera}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('region', { name: 'Minimap' })).toBeInTheDocument();
    expect(screen.getByLabelText('Map radar')).toBeInTheDocument();
    expect(screen.getByText('24 ms')).toBeInTheDocument();
    expect(getMinimapSnapshot).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Open game menu' }));
    expect(onOpenPauseMenu).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reset camera' }));
    expect(onResetCamera).toHaveBeenCalledTimes(1);

    const callsBefore = getMinimapSnapshot.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(getMinimapSnapshot.mock.calls.length).toBeGreaterThan(callsBefore);

    // Collapse via button
    fireEvent.click(screen.getByRole('button', { name: 'Collapse minimap' }));
    expect(screen.queryByLabelText('Map radar')).toBeNull();
    expect(screen.getByText('Greek Wilderness')).toBeInTheDocument();

    // Expand via M hotkey
    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByLabelText('Map radar')).toBeInTheDocument();

    vi.useRealTimers();
  });

  it('shows themed tooltips on hover for all minimap buttons without blocking clicks', async () => {
    const { engine } = createMockEngine(sampleSnapshot);
    const onOpenPauseMenu = vi.fn();
    const onResetCamera = vi.fn();

    render(
      <ChakraProvider value={system}>
        <MinimapHud
          connectionQuality="good"
          engine={engine}
          pingMs={24}
          size={140}
          onOpenPauseMenu={onOpenPauseMenu}
          onResetCamera={onResetCamera}
        />
      </ChakraProvider>
    );

    const menuBtn = screen.getByRole('button', { name: 'Open game menu' });
    fireEvent.mouseEnter(menuBtn.parentElement as HTMLElement);
    expect(await screen.findByText('Game Menu (ESC)')).toBeInTheDocument();
    fireEvent.click(menuBtn);
    expect(onOpenPauseMenu).toHaveBeenCalledTimes(1);

    const resetBtn = screen.getByRole('button', { name: 'Reset camera' });
    fireEvent.mouseEnter(resetBtn.parentElement as HTMLElement);
    expect(await screen.findByText('Reset Camera')).toBeInTheDocument();
    fireEvent.click(resetBtn);
    expect(onResetCamera).toHaveBeenCalledTimes(1);

    const collapseBtn = screen.getByRole('button', { name: 'Collapse minimap' });
    fireEvent.mouseEnter(collapseBtn.parentElement as HTMLElement);
    expect(await screen.findByText('Hide Minimap (M)')).toBeInTheDocument();
    fireEvent.click(collapseBtn);

    const expandBtn = screen.getByRole('button', { name: 'Expand minimap' });
    fireEvent.mouseEnter(expandBtn.parentElement as HTMLElement);
    expect(await screen.findByText('Show Minimap (M)')).toBeInTheDocument();
  });
});