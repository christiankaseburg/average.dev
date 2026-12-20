import { useItemStudio } from '../../hooks/useItemStudio';
import { ItemStudioView } from './ItemStudioView';

export function ItemStudioPage() {
  const studio = useItemStudio();

  return (
    <ItemStudioView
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
    />
  );
}
