import { useDevStudio } from '../../hooks/useDevStudio';
import { DevStudioView } from './DevStudioView';

export function DevStudioPage() {
  const studio = useDevStudio();

  return (
    <DevStudioView
      activeCategory={studio.activeCategory}
      onCategoryChange={studio.setActiveCategory}
      selectedKey={studio.selectedKey}
      activeProfile={studio.activeProfile}
      exportMode={studio.exportMode}
      exportSnippet={studio.exportSnippet}
      isModified={studio.isModified}
      onSelectItem={studio.selectItem}
      onUpdateRotation={studio.updateRotation}
      onUpdateZoom={studio.updateZoom}
      onNudgeRotation={studio.nudgeRotation}
      onResetSelected={studio.resetSelected}
      onResetAll={studio.resetAll}
      onExportModeChange={studio.setExportMode}
      selectedPlayerRigId={studio.selectedPlayerRigId}
      selectedPlayerAction={studio.selectedPlayerAction}
      playerWeapon={studio.playerWeapon}
      playerEquipment={studio.playerEquipment}
      onSelectPlayerRig={studio.selectPlayerRig}
      onPlayerActionChange={studio.setSelectedPlayerAction}
      onPlayerWeaponChange={studio.setPlayerWeapon}
      onTogglePlayerEquipment={studio.togglePlayerEquipment}
      onApplyPlayerPreset={studio.applyPlayerPreset}
      selectedNpcId={studio.selectedNpcId}
      activeNpcDef={studio.activeNpcDef}
      activeNpcDraft={studio.activeNpcDraft}
      selectedNpcAction={studio.selectedNpcAction}
      activeNpcAvailableActions={studio.activeNpcAvailableActions}
      npcExportSnippet={studio.npcExportSnippet}
      onSelectNpc={studio.selectNpc}
      onNpcActionChange={studio.setSelectedNpcAction}
      onNpcAnimationsLoaded={studio.registerNpcAnimations}
      onUpdateNpcDraft={studio.updateNpcDraft}
      onResetNpcDraft={studio.resetNpcDraft}
      selectedObjectId={studio.selectedObjectId}
      activeObjectDef={studio.activeObjectDef}
      activeObjectDraft={studio.activeObjectDraft}
      previewObjectDef={studio.previewObjectDef}
      objectRenderMode={studio.objectRenderMode}
      objectExportSnippet={studio.objectExportSnippet}
      onSelectObject={studio.selectObject}
      onObjectRenderModeChange={studio.setObjectRenderMode}
      onUpdateObjectDraft={studio.updateObjectDraft}
      onResetObjectDraft={studio.resetObjectDraft}
      selectedMapAsset={studio.selectedMapAsset}
      mapArenaSize={studio.mapArenaSize}
      resourceDepleted={studio.resourceDepleted}
      showScaleRuler={studio.showScaleRuler}
      transformFxSeq={studio.transformFxSeq}
      onSelectMapAsset={studio.selectMapAsset}
      onMapArenaSizeChange={studio.setMapArenaSize}
      onResourceDepletedChange={studio.setResourceDepleted}
      onShowScaleRulerChange={studio.setShowScaleRuler}
      onTriggerTransformFx={studio.triggerTransformFx}
    />
  );
}
