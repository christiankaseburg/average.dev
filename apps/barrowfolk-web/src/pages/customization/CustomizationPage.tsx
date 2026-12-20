import { useCharacterCustomization } from '../../hooks/useCharacterCustomization';
import { useItemThumbnails } from '../../hooks/useItemThumbnails';
import { CustomizationView } from './CustomizationView';

export function CustomizationPage() {
  const customization = useCharacterCustomization();
  const thumbnails = useItemThumbnails();

  return (
    <CustomizationView
      equipment={customization.equipment}
      weapon={customization.weapon}
      colors={customization.colors}
      action={customization.action}
      playbackMode={customization.playbackMode}
      speedMode={customization.speedMode}
      playSeq={customization.playSeq}
      thumbnails={thumbnails}
      getSlotOptions={customization.getSlotOptions}
      getSlotSelectionIndex={customization.getSlotSelectionIndex}
      onCycleSlot={customization.cycleSlot}
      onSkinColorChange={customization.setSkinColor}
      onResetSkinColor={customization.resetSkinColor}
      onSlotColorChange={customization.setSlotColor}
      onResetSlotColor={customization.resetSlotColor}
      onResetAllColors={customization.resetAllColors}
      onApplyBasePreset={customization.applyBasePreset}
      onApplyStarterOutfitPreset={customization.applyStarterOutfitPreset}
      onApplyFullGearPreset={customization.applyFullGearPreset}
      onSelectAnimation={customization.selectAnimation}
      onPlaybackModeChange={customization.setPlaybackMode}
      onSpeedModeChange={customization.setSpeedMode}
      onReplayAnimation={customization.replayAnimation}
    />
  );
}
