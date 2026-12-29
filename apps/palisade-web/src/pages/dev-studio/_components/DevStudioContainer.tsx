import { type ReactNode, useCallback, useEffect } from 'react';
import { HStack } from '@chakra-ui/react';
import {
  Castle,
  Grid as GridIcon,
  Heart,
  Map as MapIcon,
  RotateCcw,
  Shield,
  Sparkles,
  Sword,
  User,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { StudioToolId, WeaponStyle } from '@average.dev/palisade-shared';
import { CombatWeaponBar } from '../../../components/combat/CombatWeaponBar';
import { EliminatedOverlay } from '../../../components/combat/EliminatedOverlay';
import { PlayerHealthHud } from '../../../components/combat/PlayerHealthHud';
import { InteractionPromptHud } from '../../../components/interactions/InteractionPromptHud';
import { PalisadeCanvas } from '../../../components/scene/PalisadeCanvas';
import { usePerformanceDebug } from '../../../components/scene/usePerformanceDebug';
import {
  PalisadeButton,
  PalisadeInfoBox,
  SpartanHelmetIcon,
} from '../../../components/ui';
import { PalisadeViewportProvider } from '../../../context/PalisadeViewportContext';
import { CharacterViewerTool } from './CharacterViewerTool';
import { DevStudioView } from './DevStudioView';
import { NpcViewerTool } from './NpcViewerTool';
import { StructureViewerTool } from './StructureViewerTool';
import { useDevStudio } from './useDevStudio';

const STUDIO_TOOL_ROUTES: Readonly<Record<StudioToolId, string>> = {
  playground: '/dev-studio/playground',
  'character-viewer': '/dev-studio/character-viewer',
  'structure-viewer': '/dev-studio/structure-viewer',
  'npc-viewer': '/dev-studio/npc-viewer',
};

function renderStudioToolContent(activeTool: StudioToolId): ReactNode {
  switch (activeTool) {
    case 'character-viewer':
      return <CharacterViewerTool />;
    case 'structure-viewer':
      return <StructureViewerTool />;
    case 'npc-viewer':
      return <NpcViewerTool />;
    default:
      return undefined;
  }
}

export interface DevStudioContainerProps {
  initialTool?: StudioToolId;
}

export function DevStudioContainer({ initialTool = 'playground' }: DevStudioContainerProps) {
  const navigate = useNavigate();
  const studio = useDevStudio(initialTool);
  const { isNavOpen, closeNav, selectTool } = studio;
  const { uiSnapshot } = studio.viewport;
  const perfDebug = usePerformanceDebug(
    studio.viewport.engine,
    studio.activeTool === 'playground'
  );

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
    <HStack flexWrap="wrap" gap={1.5} justify="flex-end" pointerEvents="auto">
      {/* Map switcher */}
      <HStack
        aria-label="Playground map selector"
        bg="var(--palisade-panel-recessed)"
        borderColor="var(--palisade-panel-border)"
        borderRadius="lg"
        borderWidth="1.5px"
        gap={1}
        p={1}
        role="group"
      >
        <MapIcon aria-hidden="true" color="currentColor" size={12} style={{ marginLeft: 3 }} />
        {studio.availableMaps.map((map) => {
          const isActive = map.id === studio.activeMapId;
          return (
            <PalisadeButton
              key={map.id}
              aria-pressed={isActive}
              disabled={studio.isLoadingMap}
              minH="30px"
              px={2.5}
              size="xs"
              variant={isActive ? 'emerald' : 'stone'}
              onClick={() => studio.selectMap(map.id)}
            >
              {map.id === 'uv_playground' ? 'UV' : map.name} ({map.playableSize}m)
            </PalisadeButton>
          );
        })}
      </HStack>

      {/* Class toggle */}
      <HStack
        aria-label="Playground build switch"
        bg="var(--palisade-panel-recessed)"
        borderColor="var(--palisade-panel-border)"
        borderRadius="lg"
        borderWidth="1.5px"
        gap={1}
        p={1}
        role="group"
      >
        <PalisadeButton
          aria-pressed={studio.buildType === 'regular'}
          minH="30px"
          px={2.5}
          size="xs"
          variant={studio.buildType === 'regular' ? 'gold' : 'stone'}
          onClick={() => studio.setBuildType('regular')}
        >
          <Sword aria-hidden="true" size={12} />
          Regular
        </PalisadeButton>
        <PalisadeButton
          aria-pressed={studio.buildType === 'mage'}
          minH="30px"
          px={2.5}
          size="xs"
          variant={studio.buildType === 'mage' ? 'gold' : 'stone'}
          onClick={() => studio.setBuildType('mage')}
        >
          <Sparkles aria-hidden="true" size={12} />
          Mage
        </PalisadeButton>
      </HStack>

      {/* Quick Combat Controls */}
      <HStack gap={1} flexWrap="wrap">
        <PalisadeButton minH="32px" px={2.5} size="xs" variant="stone" onClick={studio.resetDummies}>
          <RotateCcw aria-hidden="true" size={12} />
          Reset Dummies
        </PalisadeButton>

        <PalisadeButton
          minH="32px"
          px={2.5}
          size="xs"
          variant="crimson"
          onClick={() => studio.applySelfDamageTest(25)}
        >
          -25 HP
        </PalisadeButton>

        {studio.localHp < studio.localMaxHp && (
          <PalisadeButton
            minH="32px"
            px={2.5}
            size="xs"
            variant="emerald"
            onClick={studio.healLocalPlayer}
          >
            <Heart aria-hidden="true" size={12} />
            Heal
          </PalisadeButton>
        )}
      </HStack>

      {/* Quick Developer Tools (Grid, Colliders, and 1-click viewer jumps) */}
      <HStack
        aria-label="Quick developer tools"
        bg="var(--palisade-panel-recessed)"
        borderColor="var(--palisade-panel-border)"
        borderRadius="lg"
        borderWidth="1.5px"
        gap={1}
        p={1}
        role="group"
      >
        <PalisadeInfoBox content="Toggle Build Grid" placement="bottom" triggerOnClick={false}>
          <PalisadeButton
            aria-label="Toggle build grid"
            aria-pressed={perfDebug.showBuildGrid}
            minH="30px"
            minW="30px"
            px={2}
            size="xs"
            variant={perfDebug.showBuildGrid ? 'gold' : 'stone'}
            onClick={perfDebug.toggleBuildGrid}
          >
            <GridIcon aria-hidden="true" size={13} />
          </PalisadeButton>
        </PalisadeInfoBox>

        <PalisadeInfoBox
          content="Toggle Collision Debug"
          placement="bottom"
          triggerOnClick={false}
        >
          <PalisadeButton
            aria-label="Toggle collision debug"
            aria-pressed={perfDebug.showCollisionDebug}
            minH="30px"
            minW="30px"
            px={2}
            size="xs"
            variant={perfDebug.showCollisionDebug ? 'gold' : 'stone'}
            onClick={perfDebug.toggleCollisionDebug}
          >
            <Shield aria-hidden="true" size={13} />
          </PalisadeButton>
        </PalisadeInfoBox>

        <PalisadeInfoBox
          content="Open Character Viewer"
          placement="bottom"
          triggerOnClick={false}
        >
          <PalisadeButton
            aria-label="Open Character Viewer"
            minH="30px"
            minW="30px"
            px={2}
            size="xs"
            variant="stone"
            onClick={() => handleSelectTool('character-viewer')}
          >
            <User aria-hidden="true" size={13} />
          </PalisadeButton>
        </PalisadeInfoBox>

        <PalisadeInfoBox
          content="Open Structure Viewer"
          placement="bottom"
          triggerOnClick={false}
        >
          <PalisadeButton
            aria-label="Open Structure Viewer"
            minH="30px"
            minW="30px"
            px={2}
            size="xs"
            variant="stone"
            onClick={() => handleSelectTool('structure-viewer')}
          >
            <Castle aria-hidden="true" size={13} />
          </PalisadeButton>
        </PalisadeInfoBox>

        <PalisadeInfoBox content="Open NPC Viewer" placement="bottom" triggerOnClick={false}>
          <PalisadeButton
            aria-label="Open NPC Viewer"
            minH="30px"
            minW="30px"
            px={2}
            size="xs"
            variant="stone"
            onClick={() => handleSelectTool('npc-viewer')}
          >
            <SpartanHelmetIcon size={14} />
          </PalisadeButton>
        </PalisadeInfoBox>
      </HStack>
    </HStack>
  );

  return (
    <PalisadeViewportProvider controller={studio.viewport}>
      <DevStudioView
        activeTool={studio.activeTool}
        buildCatalog={studio.buildCatalog}
        buildRotationDeg={studio.buildMode.rotationDeg}
        cameraCapabilities={uiSnapshot.cameraCapabilities}
        cameraMode={uiSnapshot.cameraMode}
        canDeleteSelectedStructure={studio.buildMode.canDeleteSelectedStructure}
        healthBarSlot={
          <PlayerHealthHud
            alive={studio.localHp > 0}
            buildType={studio.buildType}
            hp={studio.localHp}
            maxHp={studio.localMaxHp}
            playerName="Studio Hero"
          />
        }
        isBuildMode={studio.buildMode.isBuildMode}
        isNavOpen={studio.isNavOpen}
        isPointerLocked={uiSnapshot.isPointerLocked}
        overlaySlot={
          <>
            <InteractionPromptHud
              candidate={studio.interaction.candidate}
              onInteract={studio.interaction.triggerInteract}
            />
            <EliminatedOverlay
              visible={studio.localHp <= 0}
              onRespawn={studio.healLocalPlayer}
            />
          </>
        }
        perfDebug={perfDebug}
        placedCount={studio.placedCount}
        selectedPlacedStructureId={studio.buildMode.selectedPlacedStructureId}
        selectedStructureId={studio.buildMode.selectedStructureId}
        toolContent={renderStudioToolContent(studio.activeTool)}
        tools={studio.tools}
        topRightExtraSlot={playgroundControls}
        viewport={
          <PalisadeCanvas
            ariaLabel="Developer Studio Playground viewport"
            movementInputProvider={studio.getMovementInput}
          />
        }
        weaponBarSlot={
          <CombatWeaponBar
            activeStyle={studio.weaponStyle}
            buildType={studio.buildType}
            disabled={studio.buildMode.isBuildMode || studio.localHp <= 0}
            selectedProjectileId={studio.selectedProjectileId}
            onSelectProjectile={studio.setSelectedProjectileId}
            onSelectStyle={(style: WeaponStyle) => studio.setWeaponStyle(style)}
          />
        }
        onBack={() => navigate('/')}
        onChangeCameraMode={studio.changeCameraMode}
        onClearStructures={studio.clearStructures}
        onCloseNav={studio.closeNav}
        onDeleteSelectedStructure={studio.buildMode.deleteSelectedStructure}
        onOpenNav={studio.openNav}
        onResetCamera={studio.resetCamera}
        onRotateBuild={studio.buildMode.rotate}
        onSelectStructure={studio.buildMode.selectStructure}
        onSelectTool={handleSelectTool}
        onToggleBuildMode={studio.buildMode.toggleBuildMode}
      />
    </PalisadeViewportProvider>
  );
}