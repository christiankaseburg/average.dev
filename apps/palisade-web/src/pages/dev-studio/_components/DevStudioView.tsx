import { Box, Button, Flex } from '@chakra-ui/react';
import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  PLAYGROUND_STRUCTURES,
  type StructureDefinition,
  type StudioToolDefinition,
  type StudioToolId,
} from '@average.dev/palisade-shared';
import { ViewportHud } from '../../../components/scene/ViewportHud';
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
        minH="44px"
        px={3}
        bg="rgba(18, 19, 21, 0.88)"
        borderWidth="1px"
        borderColor="whiteAlpha.200"
        backdropFilter="blur(10px)"
        color="stone.50"
        _hover={{ bg: 'rgba(34, 36, 40, 0.95)' }}
        aria-label="Open tools navigation"
        aria-expanded={isNavOpen}
        onClick={onOpenNav}
      >
        <Menu size={18} aria-hidden="true" />
        Tools
      </Button>
    </Box>
  );

  return (
    <Flex w="100%" h="100%" position="relative" overflow="hidden">
      {/* Desktop Persistent Side Navigation */}
      <Box
        display={{ base: 'none', md: 'flex' }}
        w="260px"
        h="100%"
        flexShrink={0}
        borderRightWidth="1px"
        borderColor="whiteAlpha.200"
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
              cameraMode={cameraMode}
              cameraCapabilities={cameraCapabilities}
              buildCatalog={buildCatalog}
              placedCount={placedCount}
              buildRotationDeg={buildRotationDeg}
              selectedBlueprintId={selectedStructureId}
              selectedPlacedStructureId={selectedPlacedStructureId}
              controlsHintPrefix="Playground"
              topLeftSlot={mobileMenuButton}
              topRightExtraSlot={topRightExtraSlot}
              healthBarSlot={healthBarSlot}
              weaponBarSlot={weaponBarSlot}
              isPointerLocked={isPointerLocked}
              isBuildMode={isBuildMode}
              canDeleteSelectedStructure={canDeleteSelectedStructure}
              onChangeCameraMode={onChangeCameraMode}
              onResetCamera={onResetCamera}
              onToggleBuildMode={onToggleBuildMode}
              onSelectBlueprint={onSelectStructure}
              onRotateBuild={onRotateBuild}
              onDeleteSelectedStructure={onDeleteSelectedStructure}
              onClearStructures={onClearStructures}
            />
            {overlaySlot}
          </>
        )}
      </Box>
    </Flex>
  );
}
