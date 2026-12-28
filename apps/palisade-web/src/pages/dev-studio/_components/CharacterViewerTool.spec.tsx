import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../theme/system';

import { CharacterViewerTool } from './CharacterViewerTool';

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

describe('CharacterViewerTool', () => {
  it('renders the Character Viewer title, preview viewport, and playback controls', () => {
    render(
      <ChakraProvider value={system}>
        <CharacterViewerTool />
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'Character Viewer' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Character model 3D preview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Loop:/i })).toBeInTheDocument();
  });
});
