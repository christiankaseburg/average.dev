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
import type { RenderPlayerBox } from '../../../../engine/core/SceneLayer';
import { PalisadeCanvas } from '../../../../components/scene/PalisadeCanvas';

export interface GameRoomViewProps {
  status: 'connecting' | 'connected' | 'error';
  roomId: string;
  gameName: string;
  shareUrl: string;
  players: RenderPlayerBox[];
  error: string;
  copied: boolean;
  resetCameraSeq: number;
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
  error,
  copied,
  resetCameraSeq,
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
      <PalisadeCanvas players={players} resetCameraSeq={resetCameraSeq} ariaLabel="Palisade game viewport" />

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

      {/* Bottom player list pill */}
      <Flex
        position="absolute"
        left={0}
        right={0}
        bottom={0}
        justify="center"
        pointerEvents="none"
        pb="max(0.75rem, env(safe-area-inset-bottom, 0px))"
        px={3}
      >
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
      </Flex>
    </Box>
  );
}
