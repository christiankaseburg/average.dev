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
import { Check, Copy, LogOut, RotateCcw } from 'lucide-react';
import {
  CORE_STRUCTURES,
  type StructureDefinition,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import { BuildPalette } from '../../../../components/builder/BuildPalette';
import { CameraModeToggle } from '../../../../components/scene/CameraModeToggle';
import { PalisadeCanvas } from '../../../../components/scene/PalisadeCanvas';
import type { CameraModeId } from '../../../../engine/camera/CameraMode';
import type { PalisadeEngine } from '../../../../engine/core/PalisadeEngine';
import type { RenderPlayerBox } from '../../../../engine/core/SceneLayer';
import type { MovementKeyState } from '../../../../engine/input/KeyboardMovementInput';

export interface GameRoomViewProps {
  status: 'connecting' | 'connected' | 'error';
  roomId: string;
  gameName: string;
  shareUrl: string;
  players: RenderPlayerBox[];
  structures?: StructureSnapshot[];
  buildCatalog?: readonly StructureDefinition[];
  isBuildMode?: boolean;
  selectedStructureId?: string | null;
  buildRotationDeg?: number;
  onToggleBuildMode?: () => void;
  onSelectStructure?: (id: string | null) => void;
  onRotateBuild?: () => void;
  error: string;
  copied: boolean;
  resetCameraSeq: number;
  cameraMode: CameraModeId;
  isPointerLocked?: boolean;
  onChangeCameraMode: (mode: CameraModeId) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onEngineReady?: (engine: PalisadeEngine | null) => void;
  movementInputProvider?: () => MovementKeyState | null;
  onCopyShareLink: () => void;
  onLeaveGame: () => void;
  onResetCamera: () => void;
  onBackToLobby: () => void;
}

export function GameRoomView({
  status,
  roomId,
  gameName,
  shareUrl,
  players,
  structures = [],
  buildCatalog = CORE_STRUCTURES,
  isBuildMode = false,
  selectedStructureId = null,
  buildRotationDeg = 0,
  onToggleBuildMode = () => undefined,
  onSelectStructure = () => undefined,
  onRotateBuild = () => undefined,
  error,
  copied,
  resetCameraSeq,
  cameraMode,
  isPointerLocked = false,
  onChangeCameraMode,
  onPointerLockChange,
  onEngineReady,
  movementInputProvider,
  onCopyShareLink,
  onLeaveGame,
  onResetCamera,
  onBackToLobby,
}: GameRoomViewProps) {
  if (status === 'connecting') {
    return (
      <Flex w="100%" h="100%" align="center" justify="center" p={6}>
        <Stack align="center" gap={4}>
          <Spinner size="xl" color="banner.400" />
          <Text color="stone.100">Joining game {roomId}...</Text>
        </Stack>
      </Flex>
    );
  }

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

  return (
    <Box position="relative" w="100%" h="100%">
      <PalisadeCanvas
        players={players}
        structures={structures}
        resetCameraSeq={resetCameraSeq}
        cameraMode={cameraMode}
        localSimulationMode="networked"
        movementInputProvider={movementInputProvider}
        onEngineReady={onEngineReady}
        onPointerLockChange={onPointerLockChange}
        ariaLabel="Palisade game viewport"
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
          </Text>
          <Text fontSize="xs" color="stone.300" title={shareUrl} truncate>
            {shareUrl}
          </Text>
        </Stack>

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
            bg={copied ? 'meadow.500' : 'banner.500'}
            color={copied ? 'white' : 'stone.900'}
            onClick={onCopyShareLink}
          >
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {copied ? 'Link Copied' : 'Copy Link'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            borderColor="whiteAlpha.300"
            color="stone.50"
            onClick={onResetCamera}
            aria-label="Reset camera"
          >
            <RotateCcw size={15} aria-hidden="true" />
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
        </HStack>
      </Flex>

      {/* Bottom controls hint, build palette, and player list pill */}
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
          isBuildMode={isBuildMode}
          catalog={buildCatalog}
          selectedStructureId={selectedStructureId}
          rotationDeg={buildRotationDeg}
          placedCount={structures.length}
          onToggleBuildMode={onToggleBuildMode}
          onSelectStructure={onSelectStructure}
          onRotate={onRotateBuild}
        />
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
            {cameraMode === 'third-person'
              ? isPointerLocked
                ? 'Mouse to look · WASD strafe · B build · Esc unlock'
                : 'Click viewport to lock mouse · WASD strafe · B build'
              : cameraMode === 'free-orbit'
                ? 'WASD move · Drag to orbit · Scroll zoom · B build'
                : 'WASD move · Arrows camera · Scroll zoom · B build'}
          </Text>
        )}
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
              <Text fontSize="xs" color="stone.100" fontWeight={player.isLocal ? '700' : '400'}>
                {player.name}
                {player.isLocal ? ' (You)' : ''}
              </Text>
            </HStack>
          ))}
        </HStack>
      </Stack>
    </Box>
  );
}
