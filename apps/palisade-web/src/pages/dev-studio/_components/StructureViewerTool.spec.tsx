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
      };
    }
    setAsset() {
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

    for (const name of [/^Wall$/i, /^Wood Wall$/i, /^Wood Tower$/i]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }

    for (const removedName of [/^Pillar$/i, /^Gatehouse$/i, /^Watchtower$/i]) {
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

    fireEvent.click(screen.getByRole('button', { name: /^Wood Tower$/i }));
    expect(screen.queryByRole('button', { name: /^Isolated$/i })).not.toBeInTheDocument();
    expect(screen.getByText('2×2 cells')).toBeInTheDocument();
    expect(screen.getByText('Core (Multiplayer)')).toBeInTheDocument();
  });
});
