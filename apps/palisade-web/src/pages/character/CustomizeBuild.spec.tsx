import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BUILD_APPEARANCE,
  STARTER_INVENTORY_ITEM_IDS,
  createStarterBuilds,
} from '@average.dev/palisade-shared';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { CustomizeBuildView } from './_components/CustomizeBuildView';

function renderView(overrides?: Partial<React.ComponentProps<typeof CustomizeBuildView>>) {
  const builds = createStarterBuilds(100);
  const onSaveBuild = vi.fn();
  const onSelectTab = vi.fn();
  const onBuildNameChange = vi.fn();
  const onSelectSpecialSkill = vi.fn();

  render(
    <ChakraProvider value={system}>
      <ThemeProvider>
        <CustomizeBuildView
          activeColors={{
            Character_Skin: DEFAULT_BUILD_APPEARANCE.skinTone,
            Character_Cloth: DEFAULT_BUILD_APPEARANCE.clothColor,
            Character_Hair: DEFAULT_BUILD_APPEARANCE.hairColor,
          }}
          activeTab="appearance"
          builds={builds}
          canDeleteBuild={true}
          classSkills={[]}
          customizableSlots={[]}
          defaultBuildId={builds[0].id}
          draft={builds[0]}
          facialHairOptions={[]}
          hairOptions={[]}
          hasAppearanceOverrides={false}
          inventoryIds={STARTER_INVENTORY_ITEM_IDS}
          isDefaultBuild={true}
          isDirty={false}
          playerName="Hero"
          previewWeaponId="weapon_sword_iron"
          saveFeedback={false}
          viewerStatus="ready"
          onBack={vi.fn()}
          onBuildNameChange={onBuildNameChange}
          onClassChange={vi.fn()}
          onCreateBuild={vi.fn()}
          onDeleteBuild={vi.fn()}
          onDiscardChanges={vi.fn()}
          onDuplicateBuild={vi.fn()}
          onPlayerNameChange={vi.fn()}
          onPreviewSkill={vi.fn()}
          onResetAppearance={vi.fn()}
          onResetCamera={vi.fn()}
          onRetry={vi.fn()}
          onSaveBuild={onSaveBuild}
          onSelectBuild={vi.fn()}
          onSelectFacialHair={vi.fn()}
          onSelectGearSlot={vi.fn()}
          onSelectHair={vi.fn()}
          onSelectMaterialColor={vi.fn()}
          onSelectPreviewWeapon={vi.fn()}
          onSelectSpecialSkill={onSelectSpecialSkill}
          onSelectTab={onSelectTab}
          onSetAsDefault={vi.fn()}
          onToggleWeapon={vi.fn()}
          {...overrides}
        />
      </ThemeProvider>
    </ChakraProvider>
  );

  return { builds, onSaveBuild, onSelectTab, onBuildNameChange, onSelectSpecialSkill };
}

describe('CustomizeBuildView', () => {
  it('shows unsaved badge and fires Save Build callback on click', () => {
    const { onSaveBuild, onBuildNameChange } = renderView({ isDirty: true });

    expect(screen.getByText('Unsaved Changes')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Build Name'), {
      target: { value: 'Arena Champion' },
    });
    expect(onBuildNameChange).toHaveBeenCalledWith('Arena Champion');

    fireEvent.click(screen.getByRole('button', { name: 'Save Build' }));
    expect(onSaveBuild).toHaveBeenCalledTimes(1);
  });

  it('switches tabs and shows Mage special skill selection when active', () => {
    const builds = createStarterBuilds(100);
    const { onSelectSpecialSkill } = renderView({
      activeTab: 'skills',
      draft: builds[1],
      classSkills: [
        {
          id: 'skill_inferno_ascension',
          name: 'Inferno Ascension',
          shortLabel: 'Inferno',
          description: 'Levitating fire comet.',
          requiredClass: 'mage',
          cooldownSeconds: 14,
          castDurationSeconds: 4.1,
          launchOffsetSeconds: 3.15,
          clipName: 'Cast_Inferno_Ascension',
          vfxEffectId: 'inferno_ascension',
          impactVfxEffectId: 'inferno_ascension_impact',
          projectileSpeedMetersPerSec: 34,
          maxRangeMeters: 28,
          impactRadiusMeters: 4.2,
          damage: 55,
          structureDamageMultiplier: 2,
          knockbackSpeed: 13.5,
          levitationHeightMeters: 1.9,
          colorPrimary: '#ff5a1f',
          colorSecondary: '#ffd166',
        },
      ],
    });

    const skillButton = screen.getByRole('button', { name: /Inferno Ascension/i });
    expect(skillButton).toBeInTheDocument();
    fireEvent.click(skillButton);
    expect(onSelectSpecialSkill).toHaveBeenCalledWith('skill_inferno_ascension');
  });
});
