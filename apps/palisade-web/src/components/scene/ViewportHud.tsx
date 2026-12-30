import { Box, Flex, Grid, HStack, Stack, Text, chakra } from '@chakra-ui/react';
import { Activity, RotateCcw } from 'lucide-react';
import { memo, type ReactNode } from 'react';
import type { ConnectionQuality, StructureDefinition } from '@average.dev/palisade-shared';
import { useOptionalViewport } from '../../context/ViewportContext';
import type {
  CameraModeCapabilities,
  CameraModeId,
} from '../../engine/camera/CameraMode';
import { useUserSettings } from '../../preferences/userSettingsStore';
import { BuildPalette } from '../builder/BuildPalette';
import { ActionBuildHammerIcon, Button, InfoBox } from '../ui';
import { CameraModeToggle } from './CameraModeToggle';
import { MinimapHud } from './MinimapHud';
import { PerformanceDebugOverlay } from './PerformanceDebugOverlay';
import {
  usePerformanceDebug,
  type UsePerformanceDebugResult,
} from './usePerformanceDebug';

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
  topCenterSlot?: ReactNode;
  topRightExtraSlot?: ReactNode;
  healthBarSlot?: ReactNode;
  weaponBarSlot?: ReactNode;
  bottomExtraSlot?: ReactNode;
  debugPingMs?: number | null;
  connectionQuality?: ConnectionQuality;
  showDevToolbar?: boolean;
  isTouchLayout?: boolean;
  isPointerLocked: boolean;
  isBuildMode: boolean;
  allowBuilding?: boolean;
  hideLegacyBuildPalette?: boolean;
  canDeleteSelectedStructure?: boolean;
  perfDebug?: UsePerformanceDebugResult;
  onOpenPauseMenu?: () => void;
  onChangeCameraMode: (mode: CameraModeId) => void;
  onResetCamera: () => void;
  onToggleBuildMode: () => void;
  onSelectBlueprint: (id: string | null) => void;
  onRotateBuild: () => void;
  onDeleteSelectedStructure?: () => void;
  onClearStructures?: () => void;
}

/**
 * Shared HUD overlay for both multiplayer Game rooms (`showDevToolbar={false}`)
 * and Developer Studio Playground (`showDevToolbar={true}`).
 */
export const ViewportHud = memo(function ViewportHud({
  cameraMode,
  cameraCapabilities,
  buildCatalog,
  placedCount,
  buildRotationDeg,
  selectedBlueprintId,
  selectedPlacedStructureId,
  controlsHintPrefix,
  topLeftSlot,
  topCenterSlot,
  topRightExtraSlot,
  healthBarSlot,
  weaponBarSlot,
  bottomExtraSlot,
  debugPingMs = null,
  connectionQuality = 'good',
  showDevToolbar = true,
  isTouchLayout = false,
  isPointerLocked,
  isBuildMode,
  allowBuilding = true,
  hideLegacyBuildPalette = false,
  canDeleteSelectedStructure,
  perfDebug: externalPerfDebug,
  onOpenPauseMenu,
  onChangeCameraMode,
  onResetCamera,
  onToggleBuildMode,
  onSelectBlueprint,
  onRotateBuild,
  onDeleteSelectedStructure,
  onClearStructures,
}: ViewportHudProps) {
  const viewportCtx = useOptionalViewport();
  const internalPerfDebug = usePerformanceDebug(
    viewportCtx?.engine ?? null,
    !externalPerfDebug
  );
  const perfDebug = externalPerfDebug ?? internalPerfDebug;
  const userSettings = useUserSettings();
  const controlsHint = cameraCapabilities.getControlsHint({
    isPointerLocked,
    prefix: controlsHintPrefix,
  });

  const buildPromptText = isTouchLayout
    ? 'Tap [Build] to open Build Interface'
    : 'Press [B] to open Build Interface';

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
      {showDevToolbar ? (
        <Flex
          align="flex-start"
          gap={3}
          justify="space-between"
          left={0}
          pl="max(0.75rem, env(safe-area-inset-left, 0px))"
          pointerEvents="none"
          position="absolute"
          pr="max(0.75rem, env(safe-area-inset-right, 0px))"
          pt="max(0.65rem, env(safe-area-inset-top, 0px))"
          right={0}
          top={0}
        >
          {/* Top-left: Studio mobile menu trigger + Health crest */}
          <HStack align="flex-start" flexShrink={0} gap={2.5} minW="0">
            {topLeftSlot}
            {healthBarSlot}
          </HStack>

          {topCenterSlot && (
            <Flex flex="1" justify="center" minW="0" pointerEvents="none" px={2}>
              {topCenterSlot}
            </Flex>
          )}

          {/* Top-right: Carved Studio toolbar + Perf Debug + Minimap */}
          <Stack
            align="flex-end"
            flexShrink={1}
            gap={2}
            maxW="100%"
            minW="0"
            pointerEvents="none"
          >
            <HStack
              bg="var(--palisade-panel-bg-strong)"
              borderColor="var(--palisade-panel-border-strong)"
              borderRadius="xl"
              borderWidth="2px"
              boxShadow="var(--palisade-panel-shadow), inset 0 0 0 2px var(--palisade-panel-frame-inner)"
              flexWrap="wrap"
              gap={1.5}
              justify="flex-end"
              p={1.5}
              pointerEvents="auto"
            >
              <CameraModeToggle activeMode={cameraMode} onChangeMode={onChangeCameraMode} />
              {topRightExtraSlot}
              <InfoBox
                content="Performance Debug (F3)"
                placement="bottom"
                triggerOnClick={false}
              >
                <Button
                  aria-label="Toggle performance debug"
                  aria-pressed={perfDebug.isOpen}
                  minH="32px"
                  minW="32px"
                  px={2}
                  size="xs"
                  variant={perfDebug.isOpen ? 'gold' : 'stone'}
                  onClick={perfDebug.toggleOpen}
                >
                  <Activity aria-hidden="true" size={14} />
                </Button>
              </InfoBox>
              <InfoBox
                content="Reset Camera"
                placement="bottom"
                triggerOnClick={false}
              >
                <Button
                  aria-label="Reset camera"
                  minH="32px"
                  minW="32px"
                  px={2}
                  size="xs"
                  variant="stone"
                  onClick={onResetCamera}
                >
                  <RotateCcw aria-hidden="true" size={14} />
                </Button>
              </InfoBox>
            </HStack>

            <Flex align="flex-start" flexWrap="wrap" gap={2} justify="flex-end" pointerEvents="none">
              <PerformanceDebugOverlay
                engine={viewportCtx?.engine ?? null}
                inline={true}
                isOpen={perfDebug.isOpen}
                pingMs={debugPingMs}
                showBuildGrid={perfDebug.showBuildGrid}
                showCollisionDebug={perfDebug.showCollisionDebug}
                onClose={perfDebug.close}
                onToggleBuildGrid={perfDebug.toggleBuildGrid}
                onToggleCollisionDebug={perfDebug.toggleCollisionDebug}
              />
              <MinimapHud
                connectionQuality={connectionQuality}
                engine={viewportCtx?.engine ?? null}
                pingMs={debugPingMs}
                onOpenPauseMenu={onOpenPauseMenu}
              />
            </Flex>
          </Stack>
        </Flex>
      ) : (
        <Grid
          alignItems="start"
          gap={3}
          left={0}
          pl="max(0.75rem, env(safe-area-inset-left, 0px))"
          pointerEvents="none"
          position="absolute"
          pr="max(0.75rem, env(safe-area-inset-right, 0px))"
          pt="max(0.65rem, env(safe-area-inset-top, 0px))"
          right={0}
          templateColumns="minmax(0, 1fr) auto minmax(0, 1fr)"
          top={0}
        >
          {/* Equal 1fr left track guarantees true 50% horizontal centering for Wave HUD */}
          <Box justifySelf="start" minW="0">
            {healthBarSlot}
          </Box>

          {/* Top-center: Dead-centered Wave HUD or Build Interface prompt */}
          <Flex justify="center" justifySelf="center" minW="0" pointerEvents="none" px={1}>
            {topCenterSlot ??
              (allowBuilding && !isBuildMode && userSettings.showControlHints ? (
                <chakra.button
                  alignItems="center"
                  bg="transparent"
                  borderWidth="0"
                  cursor="pointer"
                  display="inline-flex"
                  flexDirection="column"
                  gap="2px"
                  pointerEvents="auto"
                  type="button"
                  onClick={onToggleBuildMode}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <ActionBuildHammerIcon size={20} />
                  <Text
                    color="#fff8e8"
                    fontSize={{ base: '11px', md: 'sm' }}
                    fontWeight="700"
                    textShadow="0 2px 6px rgba(0, 0, 0, 0.9), 0 0 14px rgba(0, 0, 0, 0.65)"
                    whiteSpace="nowrap"
                  >
                    {buildPromptText}
                  </Text>
                </chakra.button>
              ) : null)}
          </Flex>

          {/* Equal 1fr right track: Perf Debug + Circular Minimap */}
          <Flex
            align="flex-start"
            flexWrap="wrap"
            gap={2}
            justify="flex-end"
            justifySelf="end"
            minW="0"
            pointerEvents="none"
          >
            <PerformanceDebugOverlay
              engine={viewportCtx?.engine ?? null}
              inline={true}
              isOpen={perfDebug.isOpen}
              pingMs={debugPingMs}
              showBuildGrid={perfDebug.showBuildGrid}
              showCollisionDebug={perfDebug.showCollisionDebug}
              onClose={perfDebug.close}
              onToggleBuildGrid={perfDebug.toggleBuildGrid}
              onToggleCollisionDebug={perfDebug.toggleCollisionDebug}
            />
            <MinimapHud
              connectionQuality={connectionQuality}
              engine={viewportCtx?.engine ?? null}
              pingMs={debugPingMs}
              onOpenPauseMenu={onOpenPauseMenu}
              onResetCamera={onResetCamera}
            />
          </Flex>
        </Grid>
      )}

      {/* Bottom controls: Build Palette (when active), Quick Select Weapon Bar, optional footer */}
      <Stack
        position="absolute"
        left={0}
        right={0}
        bottom={0}
        align="center"
        gap={1.5}
        pointerEvents="none"
        pb="max(0.45rem, env(safe-area-inset-bottom, 0px))"
        px={3}
      >
        {allowBuilding && !hideLegacyBuildPalette && (
          <BuildPalette
            catalog={buildCatalog}
            selectedStructureId={selectedBlueprintId}
            selectedPlacedStructureId={selectedPlacedStructureId}
            rotationDeg={buildRotationDeg}
            placedCount={placedCount}
            isBuildMode={isBuildMode}
            canDeleteSelectedStructure={canDeleteSelectedStructure}
            showCollapsedButton={showDevToolbar}
            onToggleBuildMode={onToggleBuildMode}
            onSelectStructure={onSelectBlueprint}
            onRotate={onRotateBuild}
            onDeleteSelectedStructure={onDeleteSelectedStructure}
            onClearAll={onClearStructures}
          />
        )}
        {!isBuildMode && weaponBarSlot}
        {showDevToolbar && !isBuildMode && userSettings.showControlHints && (
          <Text
            className="palisade-hud-compact-hide"
            fontSize="xs"
            color="var(--palisade-text)"
            bg="var(--palisade-hud-bg)"
            borderWidth="1px"
            borderColor="var(--palisade-hud-border)"
            px={3}
            py={1}
            borderRadius="full"
            backdropFilter="blur(6px)"
          >
            {controlsHint}
          </Text>
        )}
        {bottomExtraSlot}
      </Stack>
    </>
  );
});
