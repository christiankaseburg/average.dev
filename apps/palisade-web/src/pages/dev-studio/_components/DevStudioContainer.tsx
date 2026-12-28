import { type ReactNode, useCallback, useEffect } from 'react';
import { Button, HStack } from '@chakra-ui/react';
import { Heart, RotateCcw, Sparkles, Sword } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { StudioToolId, WeaponStyle } from '@average.dev/palisade-shared';
import { CombatWeaponBar } from '../../../components/combat/CombatWeaponBar';
import { EliminatedOverlay } from '../../../components/combat/EliminatedOverlay';
import { PlayerHealthHud } from '../../../components/combat/PlayerHealthHud';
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

  const playgroundControls = (
    <HStack
      gap={1.5}
      pointerEvents="auto"
      flexWrap="wrap"
      justify="flex-end"
    >
      {/* Easy Regular <-> Mage build switch */}
      <HStack
        role="group"
        aria-label="Playground build switch"
        gap={0.5}
        p={0.5}
        borderRadius="lg"
        bg="rgba(18, 20, 24, 0.88)"
        borderWidth="1px"
        borderColor="whiteAlpha.200"
      >
        <Button
          size="xs"
          bg={studio.buildType === 'regular' ? 'banner.500' : 'transparent'}
          color={studio.buildType === 'regular' ? 'stone.900' : 'stone.200'}
          aria-pressed={studio.buildType === 'regular'}
          onClick={() => studio.setBuildType('regular')}
        >
          <Sword size={12} aria-hidden="true" />
          Regular
        </Button>
        <Button
          size="xs"
          bg={studio.buildType === 'mage' ? '#0284c7' : 'transparent'}
          color={studio.buildType === 'mage' ? 'white' : 'stone.200'}
          aria-pressed={studio.buildType === 'mage'}
          onClick={() => studio.setBuildType('mage')}
        >
          <Sparkles size={12} aria-hidden="true" />
          Mage
        </Button>
      </HStack>

      <Button
        size="xs"
        variant="outline"
        borderColor="whiteAlpha.300"
        bg="rgba(18, 20, 24, 0.85)"
        color="stone.100"
        onClick={studio.resetDummies}
      >
        <RotateCcw size={12} aria-hidden="true" />
        Reset Dummies
      </Button>

      <Button
        size="xs"
        variant="outline"
        borderColor="red.400/50"
        bg="rgba(18, 20, 24, 0.85)"
        color="red.300"
        onClick={() => studio.applySelfDamageTest(25)}
      >
        -25 HP
      </Button>

      {studio.localHp < studio.localMaxHp && (
        <Button
          size="xs"
          variant="outline"
          borderColor="meadow.500"
          bg="rgba(18, 20, 24, 0.85)"
          color="meadow.400"
          onClick={studio.healLocalPlayer}
        >
          <Heart size={12} aria-hidden="true" />
          Heal
        </Button>
      )}
    </HStack>
  );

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
        topRightExtraSlot={playgroundControls}
        healthBarSlot={
          <PlayerHealthHud
            hp={studio.localHp}
            maxHp={studio.localMaxHp}
            buildType={studio.buildType}
            alive={studio.localHp > 0}
          />
        }
        weaponBarSlot={
          <CombatWeaponBar
            buildType={studio.buildType}
            activeStyle={studio.weaponStyle}
            selectedProjectileId={studio.selectedProjectileId}
            disabled={studio.buildMode.isBuildMode || studio.localHp <= 0}
            onSelectStyle={(style: WeaponStyle) => studio.setWeaponStyle(style)}
            onSelectProjectile={studio.setSelectedProjectileId}
          />
        }
        overlaySlot={
          <EliminatedOverlay
            visible={studio.localHp <= 0}
            onRespawn={studio.healLocalPlayer}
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
