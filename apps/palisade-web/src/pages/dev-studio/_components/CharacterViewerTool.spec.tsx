import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
} from '@average.dev/palisade-shared';
import type { ModelPreviewPlugin } from '../../../engine/preview/ModelPreviewEngine';
import {
  getSavedCharacterMaterialColors,
  resetSavedCharacterPreferences,
} from '../../../preferences/characterPreferencesStore';
import { system } from '../../../theme/system';

import { CharacterViewerTool } from './CharacterViewerTool';

const mockSetPreviewPlugin = vi.fn<(plugin: ModelPreviewPlugin | null) => void>();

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
    setPreviewPlugin(plugin: ModelPreviewPlugin | null) {
      mockSetPreviewPlugin(plugin);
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
  beforeEach(() => {
    window.localStorage.clear();
    resetSavedCharacterPreferences();
    mockSetPreviewPlugin.mockClear();
  });

  it('attaches MaterialOverridesPreviewPlugin and renders dynamic controls from catalog metadata', () => {
    render(
      <ChakraProvider value={system}>
        <CharacterViewerTool />
      </ChakraProvider>
    );

    expect(mockSetPreviewPlugin).toHaveBeenCalledTimes(1);
    expect(mockSetPreviewPlugin.mock.calls[0][0]?.id).toBe('material-overrides');

    expect(screen.getByRole('heading', { name: 'Character Viewer' })).toBeInTheDocument();
    expect(screen.getByText('Skin Tone')).toBeInTheDocument();
    expect(screen.getByText('Subligaculum')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Character model 3D preview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Loop:/i })).toBeInTheDocument();
  });

  it('updates saved character preferences per slot and resets cleanly', () => {
    render(
      <ChakraProvider value={system}>
        <CharacterViewerTool />
      </ChakraProvider>
    );

    expect(screen.getByRole('button', { name: 'Reset Skin Tone' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset Subligaculum' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Skin Tone Umber' }));
    expect(getSavedCharacterMaterialColors().Character_Skin).toBe('#7A4B2E');

    const subColorInput = screen.getByLabelText('Custom subligaculum');
    fireEvent.change(subColorInput, { target: { value: '#7e2e2b' } });
    expect(getSavedCharacterMaterialColors().Character_Cloth).toBe('#7E2E2B');
    expect(screen.getByText('#7A4B2E')).toBeInTheDocument();
    expect(screen.getByText('#7E2E2B')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset All Colors' }));
    expect(getSavedCharacterMaterialColors()).toEqual({
      Character_Skin: DEFAULT_CHARACTER_SKIN_COLOR,
      Character_Cloth: DEFAULT_SUBLIGACULUM_COLOR,
    });
  });
});
