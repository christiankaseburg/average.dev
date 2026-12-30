import {
  Box,
  Flex,
  Heading,
  HStack,
  Stack,
  Text,
} from '@chakra-ui/react';
import type { ReactNode } from 'react';
import {
  PLAYER_BUILDABLE_STRUCTURES,
  type ChatMessageEventPayload,
  type ConnectionQuality,
  type StructureDefinition,
} from '@average.dev/palisade-shared';
import type { AssetPreloadSnapshot } from '../../../../assets/AssetTypes';
import { ChatBox, type ChatFilter } from '../../../../components/chat/ChatBox';
import { ViewportHud } from '../../../../components/scene/ViewportHud';
import type { UsePerformanceDebugResult } from '../../../../components/scene/usePerformanceDebug';
import { SplashScreen } from '../../../../components/splash/SplashScreen';
import { Backdrop, Button, Panel } from '../../../../components/ui';
import type {
  CameraModeCapabilities,
  CameraModeId,
} from '../../../../engine/camera/CameraMode';

const DEFAULT_READY_PRELOAD: AssetPreloadSnapshot = {
  status: 'ready',
  loadedCount: 0,
  totalCount: 0,
  progressPercent: 100,
  currentAssetLabel: '',
  error: null,
};

export interface GameRoomViewProps {
  status: 'connecting' | 'connected' | 'error';
  roomId: string;
  gameName: string;
  debugPingMs?: number | null;
  connectionQuality?: ConnectionQuality;
  isTouchLayout?: boolean;
  isPauseOpen?: boolean;
  perfDebug?: UsePerformanceDebugResult;
  placedCount?: number;
  buildCatalog?: readonly StructureDefinition[];
  selectedStructureId?: string | null;
  selectedPlacedStructureId?: string | null;
  buildRotationDeg?: number;
  chatMessages?: readonly ChatMessageEventPayload[];
  localPlayerName?: string;
  chatFilter?: ChatFilter;
  unreadChatCount?: number;
  error: string;
  buildNotice?: string;
  preload?: AssetPreloadSnapshot;
  cameraMode: CameraModeId;
  cameraCapabilities: CameraModeCapabilities;
  isPointerLocked?: boolean;
  isBuildMode?: boolean;
  allowBuilding?: boolean;
  hideLegacyBuildPalette?: boolean;
  isChatOpen?: boolean;
  canDeleteSelectedStructure?: boolean;
  topCenterSlot?: ReactNode;
  healthBarSlot?: ReactNode;
  weaponBarSlot?: ReactNode;
  overlaySlot?: ReactNode;
  viewport?: ReactNode;
  onRetryPreload?: () => void;
  onToggleBuildMode?: () => void;
  onSelectStructure?: (id: string | null) => void;
  onRotateBuild?: () => void;
  onDeleteSelectedStructure?: () => void;
  onToggleChat?: () => void;
  onChangeChatFilter?: (filter: ChatFilter) => void;
  onSendChatMessage?: (text: string) => void;
  onOpenPauseMenu?: () => void;
  onChangeCameraMode: (mode: CameraModeId) => void;
  onResetCamera: () => void;
  onBackToLobby: () => void;
}

export function GameRoomView({
  roomId,
  gameName,
  status,
  debugPingMs = null,
  connectionQuality = 'good',
  isTouchLayout = false,
  isPauseOpen = false,
  perfDebug,
  placedCount = 0,
  buildCatalog = PLAYER_BUILDABLE_STRUCTURES,
  selectedStructureId = null,
  selectedPlacedStructureId = null,
  buildRotationDeg = 0,
  chatMessages = [],
  localPlayerName = 'Settler',
  chatFilter = 'all',
  unreadChatCount = 0,
  error,
  buildNotice = '',
  preload = DEFAULT_READY_PRELOAD,
  cameraMode,
  cameraCapabilities,
  isPointerLocked = false,
  isBuildMode = false,
  allowBuilding = true,
  hideLegacyBuildPalette = false,
  isChatOpen = true,
  canDeleteSelectedStructure = false,
  topCenterSlot,
  healthBarSlot,
  weaponBarSlot,
  overlaySlot,
  viewport,
  onRetryPreload,
  onToggleBuildMode = () => undefined,
  onSelectStructure = () => undefined,
  onRotateBuild = () => undefined,
  onDeleteSelectedStructure,
  onToggleChat = () => undefined,
  onChangeChatFilter,
  onSendChatMessage,
  onOpenPauseMenu,
  onChangeCameraMode,
  onResetCamera,
  onBackToLobby,
}: GameRoomViewProps) {
  if (status === 'error') {
    return (
      <Backdrop showSideFlames={true} scrimOpacity={0.3}>
        <Flex
          w="100%"
          minH="100dvh"
          align="center"
          justify="center"
          pt="max(2.5rem, env(safe-area-inset-top, 0px))"
          pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
          px={6}
        >
          <Panel
            variant="stone"
            title="Could Not Join Game"
            maxW="md"
            w="full"
            p={6}
            textAlign="center"
          >
            <Stack gap={4} align="center">
              <Heading as="h1" size="lg" color="var(--palisade-heading)" srOnly>
                Could Not Join Game
              </Heading>
              <Text fontSize="sm" color="var(--palisade-text)">
                {error}
              </Text>
              <Button variant="gold" onClick={onBackToLobby}>
                Back to Game Lobby
              </Button>
            </Stack>
          </Panel>
        </Flex>
      </Backdrop>
    );
  }

  if (preload.status === 'error') {
    return (
      <Backdrop showSideFlames={true} scrimOpacity={0.3}>
        <Flex
          w="100%"
          minH="100dvh"
          align="center"
          justify="center"
          pt="max(2.5rem, env(safe-area-inset-top, 0px))"
          pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
          px={6}
        >
          <Panel
            variant="stone"
            title="Failed to Load Assets"
            maxW="md"
            w="full"
            p={6}
            textAlign="center"
          >
            <Stack gap={4} align="center">
              <Heading as="h1" size="lg" color="var(--palisade-heading)" srOnly>
                Failed to Load Assets
              </Heading>
              <Text fontSize="sm" color="var(--palisade-text)">
                {preload.error || 'Unable to load required 3D game models.'}
              </Text>
              <HStack justify="center" gap={3} flexWrap="wrap">
                {onRetryPreload && (
                  <Button variant="emerald" onClick={onRetryPreload}>
                    Retry Asset Load
                  </Button>
                )}
                <Button variant="gold" onClick={onBackToLobby}>
                  Back to Game Lobby
                </Button>
              </HStack>
            </Stack>
          </Panel>
        </Flex>
      </Backdrop>
    );
  }

  if (status === 'connecting' || preload.status !== 'ready') {
    const assetStatusText =
      preload.totalCount > 0
        ? `Loading ${preload.currentAssetLabel || '3D models'} (${preload.loadedCount}/${preload.totalCount})...`
        : status === 'connecting'
          ? `Joining game ${roomId}...`
          : `Entering ${gameName}`;
    return (
      <SplashScreen
        statusText={assetStatusText}
        progressPercent={preload.progressPercent}
      />
    );
  }

  return (
    <Box position="relative" w="100%" h="100dvh" overflow="hidden">
      {viewport}
      {buildNotice && (
        <Box
          role="status"
          aria-live="polite"
          position="absolute"
          top="max(4.75rem, env(safe-area-inset-top, 0px))"
          left="50%"
          transform="translateX(-50%)"
          zIndex={20}
          pointerEvents="none"
          px={4}
          py={2}
          borderRadius="full"
          bg="rgba(127, 29, 29, 0.92)"
          borderWidth="1px"
          borderColor="rgba(248, 113, 113, 0.55)"
          boxShadow="0 12px 30px rgba(0, 0, 0, 0.45)"
          maxW="min(92vw, 460px)"
        >
          <Text fontSize="xs" fontWeight="600" color="stone.50" textAlign="center">
            {buildNotice}
          </Text>
        </Box>
      )}
      <ViewportHud
        allowBuilding={allowBuilding}
        buildCatalog={buildCatalog}
        buildRotationDeg={buildRotationDeg}
        cameraCapabilities={cameraCapabilities}
        cameraMode={cameraMode}
        canDeleteSelectedStructure={canDeleteSelectedStructure}
        connectionQuality={connectionQuality}
        debugPingMs={debugPingMs}
        hideLegacyBuildPalette={hideLegacyBuildPalette}
        healthBarSlot={healthBarSlot}
        isBuildMode={isBuildMode}
        isPointerLocked={isPointerLocked}
        isTouchLayout={isTouchLayout}
        perfDebug={perfDebug}
        placedCount={placedCount}
        selectedBlueprintId={selectedStructureId}
        selectedPlacedStructureId={selectedPlacedStructureId}
        showDevToolbar={false}
        topCenterSlot={topCenterSlot}
        weaponBarSlot={weaponBarSlot}
        onChangeCameraMode={onChangeCameraMode}
        onDeleteSelectedStructure={onDeleteSelectedStructure}
        onOpenPauseMenu={onOpenPauseMenu}
        onResetCamera={onResetCamera}
        onRotateBuild={onRotateBuild}
        onSelectBlueprint={onSelectStructure}
        onToggleBuildMode={onToggleBuildMode}
      />
      <ChatBox
        activeFilter={chatFilter}
        isOpen={isChatOpen}
        isPauseOpen={isPauseOpen}
        isTouchLayout={isTouchLayout}
        localPlayerName={localPlayerName}
        messages={chatMessages}
        unreadCount={unreadChatCount}
        onChangeFilter={onChangeChatFilter}
        onSendMessage={onSendChatMessage}
        onToggleOpen={onToggleChat}
      />
      {overlaySlot}
    </Box>
  );
}
