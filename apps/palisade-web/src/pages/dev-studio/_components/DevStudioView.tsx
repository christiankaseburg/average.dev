import { Box, Button, Flex, HStack, Text } from '@chakra-ui/react';
import { Menu, RotateCcw } from 'lucide-react';
import {
  PLAYGROUND_STRUCTURES,
  type StructureDefinition,
  type StructureSnapshot,
  type StudioToolDefinition,
  type StudioToolId,
} from '@average.dev/palisade-shared';
import { BuildPalette } from '../../../components/builder/BuildPalette';
import { CameraModeToggle } from '../../../components/scene/CameraModeToggle';
import { PalisadeCanvas } from '../../../components/scene/PalisadeCanvas';
import type { CameraModeId } from '../../../engine/camera/CameraMode';
import type { PalisadeEngine } from '../../../engine/core/PalisadeEngine';
import type { RenderPlayerBox } from '../../../engine/core/SceneLayer';
import type { MovementKeyState } from '../../../engine/input/KeyboardMovementInput';
import type { EnvironmentLayerOptions } from '../../../engine/layers/EnvironmentLayer';
import { StudioSideNav } from './StudioSideNav';

const PLAYGROUND_ENVIRONMENT: EnvironmentLayerOptions = {
  backgroundColor: '#18191b',
  fogColor: '#18191b',
  groundLightColor: '#2a2c30',
};

export interface DevStudioViewProps {
  tools: readonly StudioToolDefinition[];
  activeTool: StudioToolId;
  players: RenderPlayerBox[];
  structures?: StructureSnapshot[];
  buildCatalog?: readonly StructureDefinition[];
  isBuildMode?: boolean;
  selectedStructureId?: string | null;
  buildRotationDeg?: number;
  onToggleBuildMode?: () => void;
  onSelectStructure?: (id: string | null) => void;
  onRotateBuild?: () => void;
  onClearStructures?: () => void;
  resetCameraSeq: number;
  cameraMode: CameraModeId;
  isPointerLocked?: boolean;
  movementInputProvider?: () => MovementKeyState | null;
  onEngineReady?: (engine: PalisadeEngine | null) => void;
  onPointerLockChange?: (locked: boolean) => void;
  isNavOpen: boolean;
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
  players,
  structures = [],
  buildCatalog = PLAYGROUND_STRUCTURES,
  isBuildMode = false,
  selectedStructureId = null,
  buildRotationDeg = 0,
  onToggleBuildMode = () => undefined,
  onSelectStructure = () => undefined,
  onRotateBuild = () => undefined,
  onClearStructures,
  resetCameraSeq,
  cameraMode,
  isPointerLocked = false,
  movementInputProvider,
  onEngineReady,
  onPointerLockChange,
  isNavOpen,
  onSelectTool,
  onResetCamera,
  onChangeCameraMode,
  onOpenNav,
  onCloseNav,
  onBack,
}: DevStudioViewProps) {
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
            onClick={onCloseNav}
            aria-hidden="true"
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
        <PalisadeCanvas
          players={players}
          structures={structures}
          resetCameraSeq={resetCameraSeq}
          cameraMode={cameraMode}
          localSimulationMode="local"
          movementInputProvider={movementInputProvider}
          onEngineReady={onEngineReady}
          onPointerLockChange={onPointerLockChange}
          environmentOptions={PLAYGROUND_ENVIRONMENT}
          ariaLabel="Developer Studio Playground viewport"
        />

        {cameraMode === 'third-person' && (
          <Box
            position="absolute"
            top="50%"
            left="50%"
            transform="translate(-50%, -50%)"
            w="6px"
            h="6px"
            borderRadius="full"
            bg="whiteAlpha.800"
            boxShadow="0 0 0 1px rgba(0, 0, 0, 0.65)"
            pointerEvents="none"
            aria-hidden="true"
          />
        )}

        {/* Top HUD overlay */}
        <Flex
          position="absolute"
          top={0}
          left={0}
          right={0}
          justify="space-between"
          align="flex-start"
          gap={3}
          flexWrap="wrap"
          pointerEvents="none"
          pt="max(0.75rem, env(safe-area-inset-top, 0px))"
          pl="max(0.75rem, env(safe-area-inset-left, 0px))"
          pr="max(0.75rem, env(safe-area-inset-right, 0px))"
        >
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

          <HStack
            pointerEvents="auto"
            gap={2}
            p={2}
            borderRadius="xl"
            bg="rgba(18, 19, 21, 0.88)"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            backdropFilter="blur(10px)"
            flexWrap="wrap"
          >
            <CameraModeToggle activeMode={cameraMode} onChangeMode={onChangeCameraMode} />
            <Button
              size="sm"
              variant="outline"
              borderColor="whiteAlpha.300"
              color="stone.50"
              onClick={onResetCamera}
              aria-label="Reset camera"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </Button>
          </HStack>
        </Flex>

        {/* Bottom build palette and hint */}
        <Flex
          position="absolute"
          left={0}
          right={0}
          bottom={0}
          direction="column"
          align="center"
          gap={2}
          pointerEvents="none"
          pb="max(0.75rem, env(safe-area-inset-bottom, 0px))"
          px={4}
        >
          <BuildPalette
            isBuildMode={isBuildMode}
            catalog={buildCatalog}
            selectedStructureId={selectedStructureId}
            rotationDeg={buildRotationDeg}
            placedCount={structures.length}
            onToggleBuildMode={onToggleBuildMode}
            onSelectStructure={onSelectStructure}
            onRotate={onRotateBuild}
            onClearAll={onClearStructures}
          />
          {!isBuildMode && (
            <Text
              fontSize="xs"
              color="stone.200"
              bg="rgba(18, 19, 21, 0.82)"
              borderWidth="1px"
              borderColor="whiteAlpha.200"
              px={3}
              py={1.5}
              borderRadius="full"
            >
              {cameraMode === 'third-person'
                ? isPointerLocked
                  ? 'Playground · Mouse to look · WASD strafe · B build · Esc unlock'
                  : 'Playground · Click viewport to lock mouse · WASD strafe · B build'
                : cameraMode === 'free-orbit'
                  ? 'Playground · WASD move · Drag to orbit · Scroll zoom · B build'
                  : 'Playground · WASD move · Arrows camera · Scroll zoom · B build'}
            </Text>
          )}
        </Flex>
      </Box>
    </Flex>
  );
}
