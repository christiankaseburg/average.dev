import { Box } from '@chakra-ui/react';
import { CustomizeBuildView } from './CustomizeBuildView';
import { useCustomizeBuild } from './useCustomizeBuild';

export function CustomizeBuildContainer() {
  const vm = useCustomizeBuild();

  return (
    <CustomizeBuildView
      activeColors={vm.activeColors}
      activeTab={vm.activeTab}
      builds={vm.builds}
      canDeleteBuild={vm.canDeleteBuild}
      classSkills={vm.classSkills}
      customizableSlots={vm.customizableSlots}
      defaultBuildId={vm.defaultBuildId}
      draft={vm.draft}
      facialHairOptions={vm.facialHairOptions}
      hairOptions={vm.hairOptions}
      hasAppearanceOverrides={vm.hasAppearanceOverrides}
      inventoryIds={vm.inventoryIds}
      isDefaultBuild={vm.isDefaultBuild}
      isDirty={vm.isDirty}
      playerName={vm.playerName}
      previewWeaponId={vm.previewWeaponId}
      saveFeedback={vm.saveFeedback}
      viewerError={vm.viewerError}
      viewerStatus={vm.viewerStatus}
      viewport={
        <Box
          ref={vm.containerRef}
          aria-label="Build character 3D preview"
          css={{ touchAction: 'none' }}
          h="100%"
          role="img"
          w="100%"
        />
      }
      onBack={vm.handleBack}
      onBuildNameChange={vm.handleBuildNameChange}
      onClassChange={vm.handleClassChange}
      onCreateBuild={vm.handleCreateBuild}
      onDeleteBuild={vm.handleDeleteBuild}
      onDiscardChanges={vm.handleDiscardChanges}
      onDuplicateBuild={vm.handleDuplicateBuild}
      onPlayerNameChange={vm.handlePlayerNameChange}
      onPreviewSkill={vm.handlePreviewSkill}
      onResetAppearance={vm.handleResetAppearance}
      onResetCamera={vm.handleResetCamera}
      onRetry={vm.handleRetry}
      onSaveBuild={vm.handleSaveBuild}
      onSelectBuild={vm.handleSelectBuild}
      onSelectFacialHair={vm.handleSelectFacialHair}
      onSelectGearSlot={vm.handleSelectGearSlot}
      onSelectHair={vm.handleSelectHair}
      onSelectMaterialColor={vm.handleSelectMaterialColor}
      onSelectPreviewWeapon={vm.setPreviewWeaponId}
      onSelectSpecialSkill={vm.handleSelectSpecialSkill}
      onSelectTab={vm.setActiveTab}
      onSetAsDefault={vm.handleSetAsDefault}
      onToggleWeapon={vm.handleToggleWeapon}
    />
  );
}
