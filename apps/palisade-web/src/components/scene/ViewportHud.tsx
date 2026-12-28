import { Box, Button, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { StructureDefinition } from '@average.dev/palisade-shared';
import type {
  CameraModeCapabilities,
  CameraModeId,
} from '../../engine/camera/CameraMode';
import { BuildPalette } from '../builder/BuildPalette';
import { CameraModeToggle } from './CameraModeToggle';

export interface ViewportHudProps {
  cameraMode: CameraModeId;
  cameraCapabilities: CameraModeCapabilities;
  buildCatalog: readonly StructureDefinition[];
  placedCount: number;
  selectedBlueprintId: string | null;
  selectedPlacedStructureId: string | null;
  buildRotationDeg: number;
  controlsHintPrefix?: string;
  topLeftSlot?: ReactNode;
  topRightExtraSlot?: ReactNode;
  healthBarSlot?: ReactNode;
  weaponBarSlot?: ReactNode;
  bottomExtraSlot?: ReactNode;
  isPointerLocked: boolean;
  isBuildMode: boolean;
  canDeleteSelectedStructure?: boolean;
  onChangeCameraMode: (mode: CameraModeId) => void;
  onResetCamera: () => void;
  onToggleBuildMode: () => void;
  onSelectBlueprint: (id: string | null) => void;
  onRotateBuild: () => void;
  onDeleteSelectedStructure?: () => void;
  onClearStructures?: () => void;
}

/**
 * Shared HUD overlay for both multiplayer Game rooms and Developer Studio Playground.
 * Renders the camera-capability crosshair, top camera toolbar, BuildPalette, and controls hint.
 */
export function ViewportHud({
  cameraMode,
  cameraCapabilities,
  buildCatalog,
  placedCount,
  buildRotationDeg,
  selectedBlueprintId,
  selectedPlacedStructureId,
  controlsHintPrefix,
  topLeftSlot,
  topRightExtraSlot,
  healthBarSlot,
  weaponBarSlot,
  bottomExtraSlot,
  isPointerLocked,
  isBuildMode,
  canDeleteSelectedStructure,
  onChangeCameraMode,
  onResetCamera,
  onToggleBuildMode,
  onSelectBlueprint,
  onRotateBuild,
  onDeleteSelectedStructure,
  onClearStructures,
}: ViewportHudProps) {
  const controlsHint = cameraCapabilities.getControlsHint({
    isPointerLocked,
    prefix: controlsHintPrefix,
  });

  return (
    <>
      {cameraCapabilities.showCrosshair && (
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

      {/* Top HUD */}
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
        <Box>{topLeftSlot}</Box>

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
          {topRightExtraSlot}
          <Button
            size="sm"
            variant="outline"
            borderColor="whiteAlpha.300"
            color="stone.50"
            aria-label="Reset camera"
            onClick={onResetCamera}
          >
            <RotateCcw size={15} aria-hidden="true" />
          </Button>
        </HStack>
      </Flex>

      {/* Bottom controls hint, build palette, and optional footer slot */}
      <Stack
        position="absolute"
        left={0}
        right={0}
        bottom={0}
        align="center"
        gap={1.5}
        pointerEvents="none"
        pb="max(0.75rem, env(safe-area-inset-bottom, 0px))"
        px={3}
      >
        <BuildPalette
          catalog={buildCatalog}
          selectedStructureId={selectedBlueprintId}
          selectedPlacedStructureId={selectedPlacedStructureId}
          rotationDeg={buildRotationDeg}
          placedCount={placedCount}
          isBuildMode={isBuildMode}
          canDeleteSelectedStructure={canDeleteSelectedStructure}
          onToggleBuildMode={onToggleBuildMode}
          onSelectStructure={onSelectBlueprint}
          onRotate={onRotateBuild}
          onDeleteSelectedStructure={onDeleteSelectedStructure}
          onClearAll={onClearStructures}
        />
        {healthBarSlot}
        {!isBuildMode && weaponBarSlot}
        {!isBuildMode && (
          <Text
            fontSize="xs"
            color="stone.200"
            bg="rgba(18, 19, 21, 0.76)"
            borderWidth="1px"
            borderColor="whiteAlpha.150"
            px={3}
            py={1}
            borderRadius="full"
          >
            {controlsHint}
          </Text>
        )}
        {bottomExtraSlot}
      </Stack>
    </>
  );
}
