import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CHARACTER_HAIR_COLOR,
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
} from '@average.dev/palisade-shared';
import type { ModelPreviewPlugin } from '../../../engine/preview/ModelPreviewEngine';
import {
  getCharacterPreferences,
  getSavedCharacterMaterialColors,
  resetSavedCharacterPreferences,
} from '../../../preferences/characterPreferencesStore';
import { system } from '../../../theme/system';

import { CharacterViewerTool } from './CharacterViewerTool';

const mockSetPreviewPlugins = vi.fn<(plugins: readonly ModelPreviewPlugin[]) => void>();
const mockPlaySequence = vi.fn(() => true);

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
    setPreviewPlugins(plugins: readonly ModelPreviewPlugin[]) {
      mockSetPreviewPlugins(plugins);
    }
    setPreviewPlugin(plugin: ModelPreviewPlugin | null) {
      mockSetPreviewPlugins(plugin ? [plugin] : []);
    }
    playSequence = mockPlaySequence;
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
    mockSetPreviewPlugins.mockClear();
    mockPlaySequence.mockClear();
  });

  it('attaches material, equipment, and socket gizmo plugins and renders customization + gear controls', () => {
    render(
      <ChakraProvider value={system}>
        <CharacterViewerTool />
      </ChakraProvider>
    );

    expect(mockSetPreviewPlugins).toHaveBeenCalledTimes(1);
    expect(mockSetPreviewPlugins.mock.calls[0][0].map((p) => p.id)).toEqual([
      'material-overrides',
      'character-equipment',
      'socket-gizmos',
      'shader-vfx-preview',
    ]);

    expect(screen.getByRole('heading', { name: 'Character Viewer' })).toBeInTheDocument();
    expect(screen.getByText('Skin Tone')).toBeInTheDocument();
    expect(screen.getByText('Subligaculum')).toBeInTheDocument();
    expect(screen.getByText('Hair Color')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Short Crop' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Swept Warrior' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Warrior Topknot' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Moustache' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Equip Full Set' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show Sockets' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Test Punch Combo/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Test Sword Combo/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Test Bow Shot/i })).toBeInTheDocument();
  });

  it('persists hair style, moustache, and color overrides, toggles gear & sockets, and triggers punch combo', () => {
    render(
      <ChakraProvider value={system}>
        <CharacterViewerTool />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Skin Tone Umber' }));
    expect(getSavedCharacterMaterialColors().Character_Skin).toBe('#7A4B2E');

    fireEvent.click(screen.getByRole('button', { name: 'Hair Color Auburn' }));
    expect(getSavedCharacterMaterialColors().Character_Hair).toBe('#8A3F26');

    fireEvent.click(screen.getByRole('button', { name: 'Warrior Topknot' }));
    fireEvent.click(screen.getByRole('button', { name: 'Moustache' }));
    expect(getCharacterPreferences().hairAssetKey).toBe('hair_topknot');
    expect(getCharacterPreferences().facialHairAssetKey).toBe('facial_hair_moustache');

    fireEvent.click(screen.getByRole('button', { name: 'Legs' }));
    expect(screen.getByText('Hidden by Legs')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Equip Full Set' }));
    expect(screen.getByText(/Equipment & Socket Tester \(9\/9\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unequip All' }));
    expect(screen.getByText(/Equipment & Socket Tester \(0\/9\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show Sockets' }));
    expect(screen.getByRole('button', { name: 'Hide Sockets' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Test Punch Combo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Test Sword Combo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Test Bow Shot/i }));
    expect(mockPlaySequence).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole('button', { name: 'Reset Appearance' }));
    expect(getSavedCharacterMaterialColors()).toEqual({
      Character_Skin: DEFAULT_CHARACTER_SKIN_COLOR,
      Character_Cloth: DEFAULT_SUBLIGACULUM_COLOR,
      Character_Hair: DEFAULT_CHARACTER_HAIR_COLOR,
    });
    expect(getCharacterPreferences().hairAssetKey).toBeNull();
    expect(getCharacterPreferences().facialHairAssetKey).toBeNull();
  });
});
