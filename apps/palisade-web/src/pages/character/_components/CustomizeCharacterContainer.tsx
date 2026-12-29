import { Box } from '@chakra-ui/react';
import { CustomizeCharacterView } from './CustomizeCharacterView';
import { useCustomizeCharacter } from './useCustomizeCharacter';

export function CustomizeCharacterContainer() {
  const vm = useCustomizeCharacter();

  return (
    <CustomizeCharacterView
      activeColors={vm.activeColors}
      customizableSlots={vm.customizableSlots}
      facialHairAssetKey={vm.facialHairAssetKey}
      facialHairOptions={vm.facialHairOptions}
      hairAssetKey={vm.hairAssetKey}
      hairOptions={vm.hairOptions}
      hasSavedOverrides={vm.hasSavedOverrides}
      playerName={vm.playerName}
      viewerError={vm.viewerError}
      viewerStatus={vm.viewerStatus}
      viewport={
        <Box
          ref={vm.containerRef}
          aria-label="Character model 3D preview"
          css={{ touchAction: 'none' }}
          h="100%"
          role="img"
          w="100%"
        />
      }
      onBack={vm.handleBack}
      onPlayerNameChange={vm.handlePlayerNameChange}
      onResetAppearance={vm.handleResetAppearance}
      onResetCamera={vm.handleResetCamera}
      onRetry={vm.handleRetry}
      onSaveAndBack={vm.handleSaveAndBack}
      onSelectFacialHair={vm.handleSelectFacialHair}
      onSelectHair={vm.handleSelectHair}
      onSelectMaterialColor={vm.handleSelectMaterialColor}
    />
  );
}