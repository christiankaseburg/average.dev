import { type ReactNode, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudioToolId, WeaponStyle } from '@average.dev/palisade-shared';
import { CombatWeaponBar } from '../../../components/combat/CombatWeaponBar';
import { PalisadeCanvas } from '../../../components/scene/PalisadeCanvas';
import { PalisadeViewportProvider } from '../../../context/PalisadeViewportContext';
import type { EnvironmentLayerOptions } from '../../../engine/layers/EnvironmentLayer';
import { CharacterViewerTool } from './CharacterViewerTool';
import { DevStudioView } from './DevStudioView';
import { StructureViewerTool } from './StructureViewerTool';
import { useDevStudio } from './useDevStudio';

const STUDIO_TOOL_ROUTES: Readonly<Record<StudioToolId, string>> = {
  playground: '/dev-studio/playground',
  'character-viewer': '/dev-studio/character-viewer',
  'structure-viewer': '/dev-studio/structure-viewer',
};

function renderStudioToolContent(activeTool: StudioToolId): ReactNode {
  switch (activeTool) {
    case 'character-viewer':
      return <CharacterViewerTool />;
    case 'structure-viewer':
      return <StructureViewerTool />;
    default:
      return undefined;
  }
}

const PLAYGROUND_ENVIRONMENT: EnvironmentLayerOptions = {
  backgroundColor: '#18191b',
  fogColor: '#18191b',
  groundLightColor: '#2a2c30',
};

export interface DevStudioContainerProps {
  initialTool?: StudioToolId;
}

export function DevStudioContainer({ initialTool = 'playground' }: DevStudioContainerProps) {
  const navigate = useNavigate();
  const studio = useDevStudio(initialTool);
  const { isNavOpen, closeNav, selectTool } = studio;
  const { uiSnapshot } = studio.viewport;

  const handleSelectTool = useCallback(
    (toolId: StudioToolId) => {
      selectTool(toolId);
      navigate(STUDIO_TOOL_ROUTES[toolId]);
    },
    [navigate, selectTool]
  );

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
    <PalisadeViewportProvider controller={studio.viewport}>
      <DevStudioView
        tools={studio.tools}
        activeTool={studio.activeTool}
        placedCount={studio.placedCount}
        buildCatalog={studio.buildCatalog}
        selectedStructureId={studio.buildMode.selectedStructureId}
        selectedPlacedStructureId={studio.buildMode.selectedPlacedStructureId}
        buildRotationDeg={studio.buildMode.rotationDeg}
        cameraMode={uiSnapshot.cameraMode}
        cameraCapabilities={uiSnapshot.cameraCapabilities}
        isPointerLocked={uiSnapshot.isPointerLocked}
        isBuildMode={studio.buildMode.isBuildMode}
        canDeleteSelectedStructure={studio.buildMode.canDeleteSelectedStructure}
        isNavOpen={studio.isNavOpen}
        weaponBarSlot={
          <CombatWeaponBar
            activeStyle={studio.weaponStyle}
            disabled={studio.buildMode.isBuildMode}
            onSelectStyle={(style: WeaponStyle) => studio.setWeaponStyle(style)}
          />
        }
        viewport={
          <PalisadeCanvas
            ariaLabel="Developer Studio Playground viewport"
            environmentOptions={PLAYGROUND_ENVIRONMENT}
            movementInputProvider={studio.getMovementInput}
          />
        }
        toolContent={renderStudioToolContent(studio.activeTool)}
        onToggleBuildMode={studio.buildMode.toggleBuildMode}
        onSelectStructure={studio.buildMode.selectStructure}
        onRotateBuild={studio.buildMode.rotate}
        onDeleteSelectedStructure={studio.buildMode.deleteSelectedStructure}
        onClearStructures={studio.clearStructures}
        onSelectTool={handleSelectTool}
        onResetCamera={studio.resetCamera}
        onChangeCameraMode={studio.changeCameraMode}
        onOpenNav={studio.openNav}
        onCloseNav={studio.closeNav}
        onBack={() => navigate('/')}
      />
    </PalisadeViewportProvider>
  );
}
