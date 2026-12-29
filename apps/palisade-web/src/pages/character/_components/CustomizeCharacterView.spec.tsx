import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CHARACTER_HAIR_COLOR,
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
  getAssetDefinition,
  getItemsByEquipmentSlot,
} from '@average.dev/palisade-shared';
import { ThemeProvider } from '../../../context/ThemeContext';
import { system } from '../../../theme/system';
import { CustomizeCharacterView } from './CustomizeCharacterView';

describe('CustomizeCharacterView', () => {
  it('renders display name, appearance controls, and navigation without equipment tools', () => {
    const baseAsset = getAssetDefinition('character_base');
    const onPlayerNameChange = vi.fn();
    const onSelectHair = vi.fn();
    const onSelectFacialHair = vi.fn();
    const onSelectMaterialColor = vi.fn();
    const onResetAppearance = vi.fn();
    const onResetCamera = vi.fn();
    const onSaveAndBack = vi.fn();
    const onBack = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <CustomizeCharacterView
            activeColors={{
              Character_Hair: DEFAULT_CHARACTER_HAIR_COLOR,
              Character_Cloth: DEFAULT_SUBLIGACULUM_COLOR,
              Character_Skin: DEFAULT_CHARACTER_SKIN_COLOR,
            }}
            customizableSlots={baseAsset?.customizableMaterials ?? []}
            facialHairAssetKey={null}
            facialHairOptions={getItemsByEquipmentSlot('facialHair')}
            hairAssetKey={null}
            hairOptions={getItemsByEquipmentSlot('hair')}
            hasSavedOverrides={true}
            playerName="Leonidas"
            viewerStatus="ready"
            viewport={<div data-testid="character-canvas" />}
            onBack={onBack}
            onPlayerNameChange={onPlayerNameChange}
            onResetAppearance={onResetAppearance}
            onResetCamera={onResetCamera}
            onRetry={vi.fn()}
            onSaveAndBack={onSaveAndBack}
            onSelectFacialHair={onSelectFacialHair}
            onSelectHair={onSelectHair}
            onSelectMaterialColor={onSelectMaterialColor}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'Customize Character' })).toBeInTheDocument();
    expect(screen.getByTestId('character-canvas')).toBeInTheDocument();
    expect(screen.getByText('Leonidas')).toBeInTheDocument();

    // No Developer Studio equipment, socket, or combat animation controls
    expect(screen.queryByText(/Equipment & Socket Tester/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Equip Full Set/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show Sockets/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Test Punch Combo/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Display Name'), {
      target: { value: 'Pericles' },
    });
    expect(onPlayerNameChange).toHaveBeenCalledWith('Pericles');

    fireEvent.click(screen.getByRole('button', { name: 'Warrior Topknot' }));
    expect(onSelectHair).toHaveBeenCalledWith('hair_topknot');

    fireEvent.click(screen.getByRole('button', { name: 'Moustache' }));
    expect(onSelectFacialHair).toHaveBeenCalledWith('facial_hair_moustache');

    fireEvent.click(screen.getByRole('button', { name: 'Skin Tone Umber' }));
    expect(onSelectMaterialColor).toHaveBeenCalledWith(['Character_Skin'], '#7A4B2E');

    fireEvent.click(screen.getByRole('button', { name: 'Reset Appearance' }));
    expect(onResetAppearance).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reset camera' }));
    expect(onResetCamera).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Save & Return to Menu' }));
    expect(onSaveAndBack).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});