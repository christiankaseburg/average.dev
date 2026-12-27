import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudioToolId } from '@average.dev/palisade-shared';
import { DevStudioView } from './DevStudioView';
import { useDevStudio } from './useDevStudio';

export interface DevStudioContainerProps {
  initialTool?: StudioToolId;
}

export function DevStudioContainer({ initialTool = 'playground' }: DevStudioContainerProps) {
  const navigate = useNavigate();
  const studio = useDevStudio(initialTool);
  const { isNavOpen, closeNav } = studio;

  useEffect(() => {
    if (!isNavOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        closeNav();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNavOpen, closeNav]);

  return (
    <DevStudioView
      tools={studio.tools}
      activeTool={studio.activeTool}
      players={studio.previewPlayers}
      structures={studio.structures}
      buildCatalog={studio.buildCatalog}
      isBuildMode={studio.buildMode.isBuildMode}
      selectedStructureId={studio.buildMode.selectedStructureId}
      buildRotationDeg={studio.buildMode.rotationDeg}
      onToggleBuildMode={studio.buildMode.toggleBuildMode}
      onSelectStructure={studio.buildMode.selectStructure}
      onRotateBuild={studio.buildMode.rotate}
      onClearStructures={studio.clearStructures}
      resetCameraSeq={studio.resetCameraSeq}
      cameraMode={studio.cameraMode}
      isPointerLocked={studio.isPointerLocked}
      movementInputProvider={studio.getMovementInput}
      onEngineReady={studio.handleEngineReady}
      onPointerLockChange={studio.handlePointerLockChange}
      isNavOpen={studio.isNavOpen}
      onSelectTool={studio.selectTool}
      onResetCamera={studio.resetCamera}
      onChangeCameraMode={studio.changeCameraMode}
      onOpenNav={studio.openNav}
      onCloseNav={studio.closeNav}
      onBack={() => navigate('/')}
    />
  );
}
