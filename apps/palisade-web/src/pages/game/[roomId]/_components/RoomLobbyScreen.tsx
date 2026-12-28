import { useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Sparkles,
  Sword,
  UserMinus,
} from 'lucide-react';
import {
  CHARACTER_BUILD_PROFILES,
  type CharacterBuildType,
  type PlayerBoxSnapshot,
} from '@average.dev/palisade-shared';
import { BuildChoiceCards } from '../../../../components/combat/BuildChoiceCards';
import { ConnectionBadge } from '../../../../components/combat/ConnectionBadge';

export interface RoomLobbyScreenProps {
  roomId: string;
  gameName: string;
  players: readonly PlayerBoxSnapshot[];
  localSessionId: string;
  hostSessionId: string;
  onSetReady: (buildType: CharacterBuildType, ready: boolean) => void;
  onStartGame: () => void;
  onTransferLeader: (targetSessionId: string) => void;
  onKickPlayer: (targetSessionId: string) => void;
  onLeaveLobby: () => void;
}

export function RoomLobbyScreen({
  roomId,
  gameName,
  players,
  localSessionId,
  hostSessionId,
  onSetReady,
  onStartGame,
  onTransferLeader,
  onKickPlayer,
  onLeaveLobby,
}: RoomLobbyScreenProps) {
  const localPlayer = players.find((p) => p.sessionId === localSessionId);
  const [selectedBuild, setSelectedBuild] = useState<CharacterBuildType>(
    localPlayer?.buildType ?? 'regular'
  );
  const [copied, setCopied] = useState(false);

  const isLeader = localSessionId === hostSessionId;
  const isReady = localPlayer?.ready ?? false;
  const allPlayersReady = players.length > 0 && players.every((p) => p.ready);

  const handleCopyQuickLink = async (): Promise<void> => {
    const shareUrl = `${window.location.origin}/game/${roomId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSelectBuild = (nextBuild: CharacterBuildType): void => {
    setSelectedBuild(nextBuild);
    onSetReady(nextBuild, isReady);
  };

  return (
    <Box
      minH="100vh"
      w="full"
      bg="radial-gradient(circle at top, #272b33 0%, #16181c 65%)"
      color="stone.50"
      px={{ base: 4, md: 8 }}
      py={{ base: 6, md: 10 }}
      display="flex"
      justifyContent="center"
      alignItems="flex-start"
    >
      <Stack gap={6} w="full" maxW="4xl">
        {/* Header */}
        <Flex
          justify="space-between"
          align={{ base: 'flex-start', md: 'center' }}
          direction={{ base: 'column', md: 'row' }}
          gap={4}
          p={5}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.9)"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
        >
          <Stack gap={1}>
            <Text
              fontSize="xs"
              letterSpacing="0.18em"
              textTransform="uppercase"
              color="banner.400"
              fontWeight="700"
            >
              Pre-Game Lobby
            </Text>
            <Heading as="h1" size="xl" color="stone.50">
              {gameName || 'Palisade Lobby'}
            </Heading>
            <Text fontSize="xs" color="stone.300">
              Room Code: <strong>{roomId}</strong> · {players.length} player
              {players.length === 1 ? '' : 's'} connected
            </Text>
          </Stack>

          <HStack gap={2} flexWrap="wrap">
            <Button
              size="sm"
              variant="outline"
              borderColor="whiteAlpha.300"
              color="stone.100"
              onClick={() => void handleCopyQuickLink()}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? 'Link Copied' : 'Copy Quick Link'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              borderColor="red.400/50"
              color="red.300"
              onClick={onLeaveLobby}
            >
              <LogOut size={14} aria-hidden="true" />
              Leave Lobby
            </Button>
          </HStack>
        </Flex>

        {/* Party Roster */}
        <Stack
          gap={3}
          p={5}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.88)"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
        >
          <Heading as="h2" size="md" color="stone.50">
            Party Roster
          </Heading>
          <Stack gap={2}>
            {players.map((player) => {
              const isRowLeader = player.sessionId === hostSessionId;
              const isSelf = player.sessionId === localSessionId;
              const buildProfile = CHARACTER_BUILD_PROFILES[player.buildType];

              return (
                <Flex
                  key={player.sessionId}
                  justify="space-between"
                  align={{ base: 'flex-start', sm: 'center' }}
                  direction={{ base: 'column', sm: 'row' }}
                  gap={3}
                  p={3.5}
                  borderRadius="xl"
                  bg="rgba(255, 255, 255, 0.04)"
                  borderWidth="1px"
                  borderColor={isSelf ? 'rgba(214, 158, 46, 0.65)' : 'rgba(255, 255, 255, 0.14)'}
                >
                  <HStack gap={3} flexWrap="wrap">
                    <Box
                      w="12px"
                      h="12px"
                      borderRadius="full"
                      bg={player.color}
                      flexShrink={0}
                    />
                    <Text fontWeight="700" color="stone.50">
                      {player.name}
                      {isSelf ? ' (You)' : ''}
                    </Text>
                    {isRowLeader && (
                      <Badge
                        size="xs"
                        bg="rgba(214, 158, 46, 0.22)"
                        color="banner.400"
                        borderRadius="full"
                        px={2}
                        display="inline-flex"
                        alignItems="center"
                        gap={1}
                      >
                        <Crown size={11} aria-hidden="true" />
                        Leader
                      </Badge>
                    )}
                    <ConnectionBadge
                      quality={player.connectionQuality}
                      pingMs={player.pingMs}
                    />
                  </HStack>

                  <HStack gap={2} flexWrap="wrap">
                    <Badge
                      size="xs"
                      bg={
                        player.buildType === 'mage'
                          ? 'rgba(56, 189, 248, 0.18)'
                          : 'rgba(214, 158, 46, 0.22)'
                      }
                      color={player.buildType === 'mage' ? '#7dd3fc' : '#f6e05e'}
                      borderRadius="full"
                      px={2}
                      display="inline-flex"
                      alignItems="center"
                      gap={1}
                    >
                      {player.buildType === 'mage' ? (
                        <Sparkles size={10} aria-hidden="true" />
                      ) : (
                        <Sword size={10} aria-hidden="true" />
                      )}
                      {buildProfile.label}
                    </Badge>

                    <Badge
                      size="xs"
                      bg={player.ready ? 'rgba(34, 197, 94, 0.22)' : 'rgba(255, 255, 255, 0.1)'}
                      color={player.ready ? '#86efac' : '#e4dac8'}
                      borderRadius="full"
                      px={2.5}
                    >
                      {player.ready ? 'Ready' : 'Not Ready'}
                    </Badge>

                    {isLeader && !isSelf && (
                      <>
                        <Button
                          size="xs"
                          variant="outline"
                          bg="rgba(214, 158, 46, 0.14)"
                          borderColor="rgba(214, 158, 46, 0.65)"
                          color="#f6e05e"
                          _hover={{ bg: 'rgba(214, 158, 46, 0.24)' }}
                          onClick={() => onTransferLeader(player.sessionId)}
                        >
                          <Crown size={12} aria-hidden="true" />
                          Make Leader
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          borderColor="red.400/50"
                          color="red.300"
                          onClick={() => onKickPlayer(player.sessionId)}
                        >
                          <UserMinus size={12} aria-hidden="true" />
                          Kick
                        </Button>
                      </>
                    )}
                  </HStack>
                </Flex>
              );
            })}
          </Stack>
        </Stack>

        {/* Build selection + Ready + Start Game */}
        <Stack
          gap={4}
          p={5}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.9)"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
        >
          <Heading as="h2" size="md" color="stone.50">
            Choose Your Build
          </Heading>
          <BuildChoiceCards
            selectedBuild={selectedBuild}
            onSelectBuild={handleSelectBuild}
          />

          <Flex
            justify="space-between"
            align={{ base: 'stretch', sm: 'center' }}
            direction={{ base: 'column', sm: 'row' }}
            gap={3}
            pt={2}
          >
            <Button
              size="lg"
              bg={isReady ? 'whiteAlpha.200' : 'meadow.500'}
              color={isReady ? 'stone.100' : 'white'}
              _hover={{ opacity: 0.92 }}
              onClick={() => onSetReady(selectedBuild, !isReady)}
            >
              <Check size={16} aria-hidden="true" />
              {isReady ? 'Cancel Ready' : `Ready Up as ${CHARACTER_BUILD_PROFILES[selectedBuild].label}`}
            </Button>

            {isLeader ? (
              <Stack gap={1} align={{ base: 'stretch', sm: 'flex-end' }}>
                <Button
                  size="lg"
                  bg="banner.500"
                  color="stone.900"
                  disabled={!allPlayersReady}
                  _hover={{ opacity: 0.92 }}
                  onClick={onStartGame}
                >
                  <Play size={16} aria-hidden="true" />
                  Start Game
                </Button>
                {!allPlayersReady && (
                  <Text fontSize="xs" color="stone.400">
                    Waiting for every player to mark Ready.
                  </Text>
                )}
              </Stack>
            ) : (
              <Text fontSize="sm" color="stone.300">
                Waiting for the party leader to start the game.
              </Text>
            )}
          </Flex>
        </Stack>
      </Stack>
    </Box>
  );
}
