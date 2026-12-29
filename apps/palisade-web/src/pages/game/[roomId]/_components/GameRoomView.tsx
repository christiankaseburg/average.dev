import {
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  Spinner,
  Stack,
  Text,
} from '@chakra-ui/react';
import { Check, Copy, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  PLAYER_BUILDABLE_STRUCTURES,
  type ChatMessageEventPayload,
  type StructureDefinition,
} from '@average.dev/palisade-shared';
import type { AssetPreloadSnapshot } from '../../../../assets/AssetTypes';
import { ChatBox, type ChatFilter } from '../../../../components/chat/ChatBox';
import { ViewportHud } from '../../../../components/scene/ViewportHud';
import type {
  CameraModeCapabilities,
  CameraModeId,
} from '../../../../engine/camera/CameraMode';
import type { RenderPlayerCharacter } from '../../../../engine/core/SceneLayer';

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
  mapName?: string;
  mapSize?: number;
  gameMode?: 'survivor' | 'sandbox';
  debugPingMs?: number | null;
  shareUrl: string;
  players: RenderPlayerCharacter[];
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
  copied: boolean;
  cameraMode: CameraModeId;
  cameraCapabilities: CameraModeCapabilities;
  isPointerLocked?: boolean;
  isBuildMode?: boolean;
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
  onChangeCameraMode: (mode: CameraModeId) => void;
  onCopyShareLink: () => void;
  onLeaveGame: () => void;
  onResetCamera: () => void;
  onBackToLobby: () => void;
}

export function GameRoomView({
  status,
  roomId,
  gameName,
  mapName,
  mapSize,
  gameMode,
  debugPingMs = null,
  shareUrl,
  players,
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
  copied,
  cameraMode,
  cameraCapabilities,
  isPointerLocked = false,
  isBuildMode = false,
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
  onChangeCameraMode,
  onCopyShareLink,
  onLeaveGame,
  onResetCamera,
  onBackToLobby,
}: GameRoomViewProps) {
  if (status === 'error') {
    return (
      <Flex w="100%" h="100%" align="center" justify="center" p={6}>
        <Stack
          maxW="md"
          w="full"
          gap={4}
          p={6}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.94)"
          borderWidth="1px"
          borderColor="#e53e3e"
          textAlign="center"
        >
          <Heading as="h1" size="lg" color="stone.50">
            Could Not Join Game
          </Heading>
          <Text fontSize="sm" color="stone.200">
            {error}
          </Text>
          <Button bg="banner.500" color="stone.900" onClick={onBackToLobby}>
            Back to Game Lobby
          </Button>
        </Stack>
      </Flex>
    );
  }

  if (preload.status === 'error') {
    return (
      <Flex w="100%" h="100%" align="center" justify="center" p={6}>
        <Stack
          maxW="md"
          w="full"
          gap={4}
          p={6}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.94)"
          borderWidth="1px"
          borderColor="#e53e3e"
          textAlign="center"
        >
          <Heading as="h1" size="lg" color="stone.50">
            Failed to Load Assets
          </Heading>
          <Text fontSize="sm" color="stone.200">
            {preload.error || 'Unable to load required 3D game models.'}
          </Text>
          <HStack justify="center" gap={3} flexWrap="wrap">
            {onRetryPreload && (
              <Button bg="meadow.500" color="white" onClick={onRetryPreload}>
                Retry Asset Load
              </Button>
            )}
            <Button bg="banner.500" color="stone.900" onClick={onBackToLobby}>
              Back to Game Lobby
            </Button>
          </HStack>
        </Stack>
      </Flex>
    );
  }

  if (status === 'connecting' || preload.status !== 'ready') {
    const assetStatusText =
      preload.totalCount > 0
        ? `Loading ${preload.currentAssetLabel || '3D models'} (${preload.loadedCount}/${preload.totalCount})... ${preload.progressPercent}%`
        : 'Preparing 3D game assets...';
    return (
      <Flex w="100%" h="100%" align="center" justify="center" p={6}>
        <Stack
          maxW="md"
          w="full"
          align="center"
          gap={4}
          p={6}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.92)"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
          textAlign="center"
        >
          <Spinner size="xl" color="banner.400" />
          <Stack gap={1}>
            <Heading as="h1" size="md" color="stone.50">
              {status === 'connecting'
                ? `Joining game ${roomId}...`
                : `Entering ${gameName}`}
            </Heading>
            <Text fontSize="sm" color="stone.200">
              {assetStatusText}
            </Text>
          </Stack>
          <Box
            role="progressbar"
            aria-label="Game asset loading progress"
            aria-valuenow={preload.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            w="full"
            h="10px"
            borderRadius="full"
            bg="whiteAlpha.200"
            overflow="hidden"
          >
            <Box
              h="full"
              w={`${preload.progressPercent}%`}
              bg="banner.400"
              transition="width 180ms ease"
            />
          </Box>
        </Stack>
      </Flex>
    );
  }

  const roomInfoCard = (
    <Stack
      pointerEvents="auto"
      gap={1.5}
      p={3}
      borderRadius="xl"
      bg="rgba(18, 19, 21, 0.88)"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
      backdropFilter="blur(10px)"
      maxW="min(92vw, 360px)"
    >
      <HStack gap={2} flexWrap="wrap">
        <Text fontFamily="heading" fontWeight="700" color="banner.400" fontSize="sm">
          {gameName}
        </Text>
        <Badge bg="meadow.500" color="white" px={2} py={0.5} borderRadius="full">
          {players.length} online
        </Badge>
      </HStack>
      <Text fontSize="xs" color="stone.200">
        Room: <code>{roomId}</code>
        {mapName ? ` · ${mapName}${mapSize ? ` (${mapSize}m)` : ''}` : ''}
        {gameMode ? ` · ${gameMode === 'survivor' ? 'Survivor' : 'Sandbox'}` : ''}
      </Text>
      <Text fontSize="xs" color="stone.300" title={shareUrl} truncate>
        {shareUrl}
      </Text>
    </Stack>
  );

  const roomActions = (
    <>
      <Button
        size="sm"
        bg={copied ? 'meadow.500' : 'banner.500'}
        color={copied ? 'white' : 'stone.900'}
        onClick={onCopyShareLink}
      >
        {copied ? (
          <Check size={15} aria-hidden="true" />
        ) : (
          <Copy size={15} aria-hidden="true" />
        )}
        {copied ? 'Link Copied' : 'Copy Link'}
      </Button>
      <Button
        size="sm"
        bg="#c53030"
        color="white"
        _hover={{ bg: '#9b2c2c' }}
        onClick={onLeaveGame}
      >
        <LogOut size={15} aria-hidden="true" />
        Leave
      </Button>
    </>
  );

  const rosterPill = (
    <HStack
      pointerEvents="auto"
      gap={2}
      flexWrap="wrap"
      justify="center"
      px={3}
      py={2}
      borderRadius="full"
      bg="rgba(18, 19, 21, 0.84)"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
      backdropFilter="blur(8px)"
    >
      {players.map((player) => (
        <HStack key={player.sessionId} gap={1.5}>
          <Box w="10px" h="10px" borderRadius="sm" bg={player.color} />
          <Text
            fontSize="xs"
            color="stone.100"
            fontWeight={player.isLocal ? '700' : '400'}
          >
            {player.name}
            {player.isLocal ? ' (You)' : ''}
          </Text>
        </HStack>
      ))}
    </HStack>
  );

  return (
    <Box position="relative" w="100%" h="100%">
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
        cameraMode={cameraMode}
        cameraCapabilities={cameraCapabilities}
        buildCatalog={buildCatalog}
        placedCount={placedCount}
        buildRotationDeg={buildRotationDeg}
        selectedBlueprintId={selectedStructureId}
        selectedPlacedStructureId={selectedPlacedStructureId}
        topLeftSlot={roomInfoCard}
        topCenterSlot={topCenterSlot}
        topRightExtraSlot={roomActions}
        healthBarSlot={healthBarSlot}
        weaponBarSlot={weaponBarSlot}
        bottomExtraSlot={rosterPill}
        debugPingMs={debugPingMs}
        isPointerLocked={isPointerLocked}
        isBuildMode={isBuildMode}
        canDeleteSelectedStructure={canDeleteSelectedStructure}
        onChangeCameraMode={onChangeCameraMode}
        onResetCamera={onResetCamera}
        onToggleBuildMode={onToggleBuildMode}
        onSelectBlueprint={onSelectStructure}
        onRotateBuild={onRotateBuild}
        onDeleteSelectedStructure={onDeleteSelectedStructure}
      />
      <ChatBox
        messages={chatMessages}
        localPlayerName={localPlayerName}
        activeFilter={chatFilter}
        unreadCount={unreadChatCount}
        isOpen={isChatOpen}
        onToggleOpen={onToggleChat}
        onChangeFilter={onChangeChatFilter}
        onSendMessage={onSendChatMessage}
      />
      {overlaySlot}
    </Box>
  );
}
