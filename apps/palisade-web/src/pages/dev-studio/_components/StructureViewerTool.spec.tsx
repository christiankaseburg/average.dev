import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../theme/system';
import { StructureViewerTool } from './StructureViewerTool';

vi.mock('../../../engine/preview/ModelPreviewEngine', () => ({
  ModelPreviewEngine: class {
    subscribe() {
      return () => undefined;
    }
    getSnapshot() {
      return {
        activeClip: null,
        isPlaying: false,
        loop: true,
        availableClips: [],
        metadata: {
          triangles: 24,
          vertices: 48,
          dimensions: { width: 1.0, height: 1.5, depth: 0.46 },
          fileBytes: null,
        },
      };
    }
    setAsset() {
      // noop
    }
    setPreviewPlugin() {
      // noop
    }
    setPreviewPlugins() {
      // noop
    }
    playClip() {
      return false;
    }
    stop() {
      // noop
    }
    setLoop() {
      // noop
    }
    resetCamera() {
      // noop
    }
    start() {
      // noop
    }
    dispose() {
      // noop
    }
  },
}));

vi.mock('../../../assets/AssetManager', () => ({
  assetManager: {
    loadAsset: vi.fn(() => new Promise(() => undefined)),
    instantiateAsset: vi.fn(() => null),
  },
}));

describe('StructureViewerTool', () => {
  it('renders the 3 active structures, wall shape controls for walls, and hides empty animation controls', () => {
    render(
      <ChakraProvider value={system}>
        <StructureViewerTool />
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'Structure Viewer' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Structure 3D preview' })).toBeInTheDocument();

    for (const name of [
      /^Wall$/i,
      /^Defense Wall$/i,
      /^Fortified Gate$/i,
      /^Watchtower$/i,
      /^Medieval Keep$/i,
    ]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }

    for (const removedName of [/^Pillar$/i, /^Gatehouse$/i]) {
      expect(screen.queryByRole('button', { name: removedName })).not.toBeInTheDocument();
    }

    for (const shapeLabel of [
      /^Isolated$/i,
      /^End$/i,
      /^Straight$/i,
      /^Corner$/i,
      /^T-Junction$/i,
      /^Cross$/i,
    ]) {
      expect(screen.getByRole('button', { name: shapeLabel })).toBeInTheDocument();
    }

    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Loop:/i })).not.toBeInTheDocument();

    expect(screen.getByText('Model Metadata')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Watchtower$/i }));
    expect(screen.queryByRole('button', { name: /^Isolated$/i })).not.toBeInTheDocument();
    expect(screen.getByText('3×3 cells')).toBeInTheDocument();
    expect(screen.queryByText('Model Metadata')).not.toBeInTheDocument();
    expect(screen.getByText('Spec Dimensions')).toBeInTheDocument();
    expect(screen.getByText('3.24× hero (1.70m)')).toBeInTheDocument();
    expect(screen.getByText('Core (Multiplayer)')).toBeInTheDocument();

    const heroFenceBtn = screen.getByRole('button', { name: 'Hero + Fence' });
    const dimensionsBtn = screen.getByRole('button', { name: 'Dimensions & Ruler' });
    const offBtn = screen.getByRole('button', { name: 'Off' });
    expect(heroFenceBtn).toHaveAttribute('aria-pressed', 'true');
    expect(dimensionsBtn).toBeInTheDocument();
    fireEvent.click(offBtn);
    expect(offBtn).toHaveAttribute('aria-pressed', 'true');

    // Object Effects toggle works cleanly
    const fxOnBtn = screen.getByRole('button', { name: 'Effects On' });
    const fxOffBtn = screen.getByRole('button', { name: 'Effects Off' });
    expect(fxOnBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(fxOffBtn);
    expect(fxOffBtn).toHaveAttribute('aria-pressed', 'true');

    // Selecting Arcane Gate displays portal shader badges and Gate State controls
    fireEvent.click(screen.getByRole('button', { name: /^Arcane Gate$/i }));
    expect(screen.getByText('Portal Vortex Shader')).toBeInTheDocument();
    expect(screen.getByText('Electrical Arch Surge')).toBeInTheDocument();
    const closedBtn = screen.getByRole('button', { name: 'Closed' });
    const openBtn = screen.getByRole('button', { name: 'Open' });
    expect(closedBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(openBtn);
    expect(openBtn).toHaveAttribute('aria-pressed', 'true');
  });
});
