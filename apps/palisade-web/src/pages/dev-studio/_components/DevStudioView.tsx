import { Box, Button, Flex } from '@chakra-ui/react';
import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  PLAYGROUND_STRUCTURES,
  type StructureDefinition,
} from '@average.dev/palisade-shared';
import type { StudioToolDefinition, StudioToolId } from './types';
import { ViewportHud } from '../../../components/scene/ViewportHud';
import type { UsePerformanceDebugResult } from '../../../components/scene/usePerformanceDebug';
import type {
  CameraModeCapabilities,
  CameraModeId,
} from '../../../engine/camera/CameraMode';
import { StudioSideNav } from './StudioSideNav';

export interface DevStudioViewProps {
  tools: readonly StudioToolDefinition[];
  activeTool: StudioToolId;
  placedCount?: number;
  buildCatalog?: readonly StructureDefinition[];
  selectedStructureId?: string | null;
  selectedPlacedStructureId?: string | null;
  buildRotationDeg?: number;
  cameraMode: CameraModeId;
  cameraCapabilities: CameraModeCapabilities;
  isPointerLocked?: boolean;
  isBuildMode?: boolean;
  canDeleteSelectedStructure?: boolean;
  perfDebug?: UsePerformanceDebugResult;
  isNavOpen: boolean;
  topRightExtraSlot?: ReactNode;
  healthBarSlot?: ReactNode;
  weaponBarSlot?: ReactNode;
  overlaySlot?: ReactNode;
  viewport?: ReactNode;
  toolContent?: ReactNode;
  onToggleBuildMode?: () => void;
  onSelectStructure?: (id: string | null) => void;
  onRotateBuild?: () => void;
  onDeleteSelectedStructure?: () => void;
  onClearStructures?: () => void;
  onSelectTool: (toolId: StudioToolId) => void;
  onResetCamera: () => void;
  onChangeCameraMode: (mode: CameraModeId) => void;
  onOpenNav: () => void;
  onCloseNav: () => void;
  onBack: () => void;
}

export function DevStudioView({
  tools,
  activeTool,
  placedCount = 0,
  buildCatalog = PLAYGROUND_STRUCTURES,
  selectedStructureId = null,
  selectedPlacedStructureId = null,
  buildRotationDeg = 0,
  cameraMode,
  cameraCapabilities,
  isPointerLocked = false,
  isBuildMode = false,
  canDeleteSelectedStructure = true,
  perfDebug,
  isNavOpen,
  topRightExtraSlot,
  healthBarSlot,
  weaponBarSlot,
  overlaySlot,
  viewport,
  toolContent,
  onToggleBuildMode = () => undefined,
  onSelectStructure = () => undefined,
  onRotateBuild = () => undefined,
  onDeleteSelectedStructure,
  onClearStructures,
  onSelectTool,
  onResetCamera,
  onChangeCameraMode,
  onOpenNav,
  onCloseNav,
  onBack,
}: DevStudioViewProps) {
  const mobileMenuButton = (
    <Box pointerEvents="auto">
      <Button
        display={{ base: 'inline-flex', md: 'none' }}
        size="sm"
        w="44px"
        h="44px"
        minW="44px"
        minH="44px"
        p={0}
        borderRadius="lg"
        bg="var(--palisade-panel-bg-strong)"
        borderWidth="2px"
        borderColor="var(--palisade-panel-border-strong)"
        color="var(--palisade-heading)"
        boxShadow="0 4px 12px rgba(0, 0, 0, 0.28), inset 0 1px 0 var(--palisade-panel-highlight)"
        _hover={{ borderColor: 'var(--palisade-gold-top)' }}
        aria-label="Open tools navigation"
        aria-expanded={isNavOpen}
        onClick={onOpenNav}
      >
        <Menu size={20} aria-hidden="true" />
      </Button>
    </Box>
  );

  return (
    <Flex w="100%" h="100dvh" position="relative" overflow="hidden">
      {/* Desktop Persistent Side Navigation */}
      <Box
        display={{ base: 'none', md: 'flex' }}
        w="260px"
        h="100%"
        flexShrink={0}
      borderRightWidth="2px"
      borderColor="var(--palisade-panel-border-strong)"
      zIndex={10}
      >
        <StudioSideNav
          tools={tools}
          activeTool={activeTool}
          onSelectTool={onSelectTool}
          onBack={onBack}
        />
      </Box>

      {/* Mobile Slide-Over Side Navigation */}
      {isNavOpen && (
        <Box
          display={{ base: 'block', md: 'none' }}
          position="fixed"
          inset={0}
          zIndex={30}
        >
          <Box
            position="absolute"
            inset={0}
            bg="blackAlpha.700"
            aria-hidden="true"
            onClick={onCloseNav}
          />
          <Box
            position="relative"
            w="280px"
            maxW="82vw"
            h="100%"
            borderRightWidth="1px"
            borderColor="whiteAlpha.200"
            boxShadow="0 20px 50px rgba(0, 0, 0, 0.65)"
          >
            <StudioSideNav
              tools={tools}
              activeTool={activeTool}
              onSelectTool={onSelectTool}
              onBack={onBack}
              onClose={onCloseNav}
            />
          </Box>
        </Box>
      )}

      {/* Main Tool Content */}
      <Box flex="1" minW="0" h="100%" position="relative">
        {toolContent ? (
          <>
            <Box
              position="absolute"
              top="max(0.75rem, env(safe-area-inset-top, 0px))"
              left="max(0.75rem, env(safe-area-inset-left, 0px))"
              zIndex={20}
              pointerEvents="none"
            >
              {mobileMenuButton}
            </Box>
            {toolContent}
          </>
        ) : (
          <>
            {viewport}
            <ViewportHud
              buildCatalog={buildCatalog}
              buildRotationDeg={buildRotationDeg}
              cameraCapabilities={cameraCapabilities}
              cameraMode={cameraMode}
              canDeleteSelectedStructure={canDeleteSelectedStructure}
              controlsHintPrefix="Playground"
              healthBarSlot={healthBarSlot}
              isBuildMode={isBuildMode}
              isPointerLocked={isPointerLocked}
              perfDebug={perfDebug}
              placedCount={placedCount}
              selectedBlueprintId={selectedStructureId}
              selectedPlacedStructureId={selectedPlacedStructureId}
              showDevToolbar={true}
              topLeftSlot={mobileMenuButton}
              topRightExtraSlot={topRightExtraSlot}
              weaponBarSlot={weaponBarSlot}
              onChangeCameraMode={onChangeCameraMode}
              onClearStructures={onClearStructures}
              onDeleteSelectedStructure={onDeleteSelectedStructure}
              onResetCamera={onResetCamera}
              onRotateBuild={onRotateBuild}
              onSelectBlueprint={onSelectStructure}
              onToggleBuildMode={onToggleBuildMode}
            />
            {overlaySlot}
          </>
        )}
      </Box>
    </Flex>
  );
}
