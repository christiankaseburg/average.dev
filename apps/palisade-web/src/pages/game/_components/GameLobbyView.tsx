import {
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  Input,
  SimpleGrid,
  Stack,
  Text,
  chakra,
} from '@chakra-ui/react';
import type { FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import type { GameSummary } from '@average.dev/palisade-shared';
import type { ServerStatus } from './useGameLobby';

export interface GameLobbyViewProps {
  playerName: string;
  gameName: string;
  joinInput: string;
  games: GameSummary[];
  serverStatus: ServerStatus;
  isLoadingGames: boolean;
  isCreating: boolean;
  error: string;
  onPlayerNameChange: (value: string) => void;
  onGameNameChange: (value: string) => void;
  onJoinInputChange: (value: string) => void;
  onCreateGame: () => void;
  onJoinSubmit: (event: FormEvent) => void;
  onJoinRoom: (roomId: string) => void;
  onRefreshGames: () => void;
}

export function GameLobbyView({
  playerName,
  gameName,
  joinInput,
  games,
  serverStatus,
  isLoadingGames,
  isCreating,
  error,
  onPlayerNameChange,
  onGameNameChange,
  onJoinInputChange,
  onCreateGame,
  onJoinSubmit,
  onJoinRoom,
  onRefreshGames,
}: GameLobbyViewProps) {
  const statusColor =
    serverStatus === 'online'
      ? 'meadow.500'
      : serverStatus === 'checking'
        ? 'banner.500'
        : '#c53030';
  const statusLabel =
    serverStatus === 'online'
      ? 'Server Online'
      : serverStatus === 'checking'
        ? 'Connecting...'
        : 'Server Offline';

  return (
    <Stack gap={6} w="full">
      <Flex align="center" justify="space-between" gap={3} flexWrap="wrap">
        <Stack gap={1}>
          <Heading as="h1" size="2xl" color="stone.50">
            Game Lobby
          </Heading>
          <Text color="stone.200">
            Create a unique game to share its link, or join an existing room.
          </Text>
        </Stack>
        <Badge bg={statusColor} color="white" px={3} py={1} borderRadius="full">
          {statusLabel}
        </Badge>
      </Flex>

      {error && (
        <Box
          role="alert"
          p={4}
          borderRadius="xl"
          bg="rgba(197, 48, 48, 0.18)"
          borderWidth="1px"
          borderColor="#e53e3e"
        >
          <Text color="stone.50" fontSize="sm">
            {error}
          </Text>
        </Box>
      )}

      <SimpleGrid columns={{ base: 1, md: 2 }} gap={5}>
        {/* Create Game */}
        <Stack
          gap={4}
          p={{ base: 5, md: 6 }}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.88)"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
        >
          <Stack gap={1}>
            <Heading as="h2" size="lg" color="stone.50">
              Create Game
            </Heading>
            <Text fontSize="sm" color="stone.200">
              Starts a new Colyseus room using the shared UV editor map.
            </Text>
          </Stack>

          <Stack gap={3}>
            <Box>
              <chakra.label
                htmlFor="player-name-input"
                fontSize="xs"
                color="stone.200"
                display="block"
                mb={1}
              >
                Player Name
              </chakra.label>
              <Input
                id="player-name-input"
                value={playerName}
                placeholder="Settler"
                bg="stone.900"
                borderColor="whiteAlpha.300"
                color="stone.50"
                minH="44px"
                onChange={(e) => onPlayerNameChange(e.target.value)}
              />
            </Box>

            <Box>
              <chakra.label
                htmlFor="game-name-input"
                fontSize="xs"
                color="stone.200"
                display="block"
                mb={1}
              >
                Game Name
              </chakra.label>
              <Input
                id="game-name-input"
                value={gameName}
                placeholder="Palisade Outpost"
                bg="stone.900"
                borderColor="whiteAlpha.300"
                color="stone.50"
                minH="44px"
                onChange={(e) => onGameNameChange(e.target.value)}
              />
            </Box>
          </Stack>

          <Button
            size="lg"
            bg="meadow.500"
            color="white"
            _hover={{ bg: 'meadow.600' }}
            loading={isCreating}
            onClick={onCreateGame}
          >
            Create Game
          </Button>
        </Stack>

        {/* Join Game */}
        <Stack
          gap={4}
          p={{ base: 5, md: 6 }}
          borderRadius="2xl"
          bg="rgba(29, 31, 34, 0.88)"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
        >
          <Stack gap={1}>
            <Heading as="h2" size="lg" color="stone.50">
              Join Game
            </Heading>
            <Text fontSize="sm" color="stone.200">
              Paste a shared game link or room code from another player.
            </Text>
          </Stack>

          <Stack as="form" gap={3} onSubmit={onJoinSubmit}>
            <Box>
              <chakra.label
                htmlFor="join-room-input"
                fontSize="xs"
                color="stone.200"
                display="block"
                mb={1}
              >
                Room Code or Share Link
              </chakra.label>
              <Input
                id="join-room-input"
                value={joinInput}
                placeholder="e.g. abc123 or http://.../game/abc123"
                bg="stone.900"
                borderColor="whiteAlpha.300"
                color="stone.50"
                minH="44px"
                onChange={(e) => onJoinInputChange(e.target.value)}
              />
            </Box>

            <Button
              type="submit"
              size="lg"
              bg="banner.500"
              color="stone.900"
              _hover={{ bg: 'banner.400' }}
              disabled={!joinInput.trim()}
            >
              Join Room
            </Button>
          </Stack>
        </Stack>
      </SimpleGrid>

      {/* Active Games List */}
      <Stack
        gap={4}
        p={{ base: 5, md: 6 }}
        borderRadius="2xl"
        bg="rgba(29, 31, 34, 0.76)"
        borderWidth="1px"
        borderColor="whiteAlpha.200"
      >
        <Flex align="center" justify="space-between" gap={3}>
          <Heading as="h2" size="md" color="stone.50">
            Active Games ({games.length})
          </Heading>
          <Button
            size="sm"
            variant="outline"
            bg="rgba(255, 255, 255, 0.08)"
            borderColor="rgba(255, 255, 255, 0.28)"
            color="#f4efe6"
            _hover={{ bg: 'rgba(255, 255, 255, 0.16)' }}
            loading={isLoadingGames}
            onClick={onRefreshGames}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </Button>
        </Flex>

        {games.length === 0 ? (
          <Text fontSize="sm" color="stone.200">
            No active games yet. Create one above to get a shareable link!
          </Text>
        ) : (
          <Stack gap={2}>
            {games.map((game) => (
              <Flex
                key={game.roomId}
                align="center"
                justify="space-between"
                gap={3}
                flexWrap="wrap"
                p={3}
                borderRadius="xl"
                bg="stone.900"
                borderWidth="1px"
                borderColor="whiteAlpha.200"
              >
                <Box minW="0" flex="1">
                  <Flex align="center" gap={2} flexWrap="wrap">
                    <Text fontWeight="600" color="stone.50">
                      {game.gameName}
                    </Text>
                    <Badge
                      size="xs"
                      borderRadius="full"
                      px={2}
                      bg={
                        game.phase === 'playing'
                          ? 'rgba(214, 158, 46, 0.22)'
                          : 'rgba(34, 197, 94, 0.2)'
                      }
                      color={game.phase === 'playing' ? 'banner.400' : '#86efac'}
                    >
                      {game.phase === 'playing' ? 'In Match' : 'Waiting in Lobby'}
                    </Badge>
                  </Flex>
                  <Text fontSize="xs" color="stone.200">
                    ID: {game.roomId} · Leader: {game.hostName || 'Unknown'} · {game.playerCount}/
                    {game.maxPlayers} players
                  </Text>
                </Box>
                <Button
                  size="sm"
                  bg="meadow.500"
                  color="white"
                  _hover={{ bg: 'meadow.600' }}
                  onClick={() => onJoinRoom(game.roomId)}
                >
                  Join
                </Button>
              </Flex>
            ))}
          </Stack>
        )}
      </Stack>
    </Stack>
  );
}
