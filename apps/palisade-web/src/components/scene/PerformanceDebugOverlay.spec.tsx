import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EngineDebugStats } from '../../engine/core/EngineActions';
import { system } from '../../theme/system';
import { PerformanceDebugOverlay } from './PerformanceDebugOverlay';

const sampleStats: EngineDebugStats = {
  fps: 60,
  frameTimeMs: 14.2,
  maxFrameTimeMs: 18.4,
  drawCalls: 42,
  triangles: 18_540,
  lines: 120,
  points: 0,
  geometries: 19,
  textures: 7,
  programs: 4,
  mapId: 'greek_wilderness',
  mapSize: 80,
  playerCount: 2,
  structureCount: 12,
  npcCount: 0,
  projectileCount: 1,
  resourceCount: 24,
  mapPropCount: 256,
  instancedBatchCount: 18,
};

describe('PerformanceDebugOverlay', () => {
  it('renders nothing when closed', () => {
    render(
      <ChakraProvider value={system}>
        <PerformanceDebugOverlay
          isOpen={false}
          stats={sampleStats}
          showBuildGrid={false}
          showCollisionDebug={false}
          onToggleBuildGrid={vi.fn()}
          onToggleCollisionDebug={vi.fn()}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.queryByRole('region', { name: 'Performance debug window' })).toBeNull();
  });

  it('displays render, memory, map, and entity metrics and fires debug toggles', () => {
    const onToggleBuildGrid = vi.fn();
    const onToggleCollisionDebug = vi.fn();
    const onClose = vi.fn();

    render(
      <ChakraProvider value={system}>
        <PerformanceDebugOverlay
          isOpen={true}
          stats={sampleStats}
          pingMs={28}
          showBuildGrid={true}
          showCollisionDebug={false}
          onToggleBuildGrid={onToggleBuildGrid}
          onToggleCollisionDebug={onToggleCollisionDebug}
          onClose={onClose}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('region', { name: 'Performance debug window' })).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('18,540')).toBeInTheDocument();
    expect(screen.getByText('greek_wilderness (80m)')).toBeInTheDocument();
    expect(screen.getByText('28 ms')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Grid' }));
    fireEvent.click(screen.getByRole('button', { name: 'Colliders' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close performance debug' }));

    expect(onToggleBuildGrid).toHaveBeenCalledTimes(1);
    expect(onToggleCollisionDebug).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
