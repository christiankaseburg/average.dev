import type { FormEvent } from 'react';
import {
  Badge,
  Box,
  Button,
  chakra,
  Flex,
  Grid,
  Heading,
  HStack,
  Input,
  Spinner,
  Stack,
  Text,
} from '@chakra-ui/react';
import type { LobbySummary } from '@average.dev/barrowfolk-shared';
import {
  BADGE_STYLES,
  INPUT_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';

const MAX_PLAYER_PRESETS: readonly number[] = [2, 4, 8, 12, 16];

export interface LobbyViewProps {
  playerName: string;
  lobbyName: string;
  maxPlayers: number;
  lobbies: LobbySummary[];
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  onPlayerNameChange: (name: string) => void;
  onLobbyNameChange: (name: string) => void;
  onMaxPlayersChange: (count: number) => void;
  onHostLobby: () => void;
  onJoinLobby: (roomId: string) => void;
  onRefresh: () => void;
  onOpenCustomization?: () => void;
}

export function LobbyView({
  playerName,
  lobbyName,
  maxPlayers,
  lobbies,
  isLoading,
  isSubmitting,
  error,
  onPlayerNameChange,
  onLobbyNameChange,
  onMaxPlayersChange,
  onHostLobby,
  onJoinLobby,
  onRefresh,
  onOpenCustomization,
}: LobbyViewProps) {
  const hasPlayerName = playerName.trim().length > 0;

  const handleHostSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onHostLobby();
  };

  return (
    <Stack gap={6}>
      <Box
        p={{ base: 5, md: 6 }}
        borderRadius="2xl"
        border="1px solid"
        borderColor={UI_BORDER.subtle}
        bg={UI_SURFACE.panel}
        backdropFilter="blur(14px)"
        boxShadow="0 14px 36px rgba(74, 54, 32, 0.16)"
      >
        <Flex
          direction={{ base: 'column', md: 'row' }}
          align={{ base: 'stretch', md: 'center' }}
          justify="space-between"
          gap={4}
        >
          <Stack gap={1}>
            <Heading
              as="h1"
              fontFamily="var(--font-display)"
              fontSize={{ base: '2xl', md: '3xl' }}
              letterSpacing="0.06em"
              color={UI_TEXT.heading}
            >
              Gather Your Warband
            </Heading>
            <Text fontSize="sm" color={UI_TEXT.secondary}>
              Choose your fighter name, host a new Battle Royale lobby, or join an open room.
            </Text>
          </Stack>

          <Flex
            direction={{ base: 'column', sm: 'row' }}
            align={{ base: 'stretch', sm: 'flex-end' }}
            gap={3}
          >
            <Box w={{ base: 'full', md: '260px' }}>
              <chakra.label
                htmlFor="player-name-input"
                display="block"
                fontSize="xs"
                fontWeight="700"
                letterSpacing="0.06em"
                textTransform="uppercase"
                color={UI_TEXT.accent}
                mb={1.5}
              >
                Fighter Name
              </chakra.label>
              <Input
                id="player-name-input"
                placeholder="Enter your fighter name"
                value={playerName}
                maxLength={24}
                onChange={(event) => onPlayerNameChange(event.target.value)}
                {...INPUT_STYLES}
                borderColor={hasPlayerName ? UI_BORDER.strong : UI_BORDER.accent}
              />
            </Box>
            {onOpenCustomization && (
              <Button
                type="button"
                size="md"
                {...SECONDARY_BUTTON_STYLES}
                whiteSpace="nowrap"
                onClick={onOpenCustomization}
              >
                Customization
              </Button>
            )}
          </Flex>
        </Flex>
      </Box>

      {error && (
        <Box
          role="alert"
          p={4}
          borderRadius="xl"
          border="1px solid"
          borderColor={UI_BORDER.danger}
          bg="#f8dada"
        >
          <Text fontSize="sm" fontWeight="600" color={UI_TEXT.danger}>
            {error}
          </Text>
        </Box>
      )}

      <Grid templateColumns={{ base: '1fr', lg: '360px 1fr' }} gap={6} alignItems="start">
        <chakra.form
          onSubmit={handleHostSubmit}
          p={6}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          backdropFilter="blur(14px)"
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.14)"
        >
          <Stack gap={5}>
            <Stack gap={1}>
              <Heading
                as="h2"
                size="md"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color={UI_TEXT.heading}
              >
                Host a Lobby
              </Heading>
              <Text fontSize="sm" color={UI_TEXT.secondary}>
                Create a new Battle Royale room and invite others to join.
              </Text>
            </Stack>

            <Box>
              <chakra.label
                htmlFor="lobby-name-input"
                display="block"
                fontSize="xs"
                fontWeight="700"
                letterSpacing="0.06em"
                textTransform="uppercase"
                color={UI_TEXT.secondary}
                mb={1.5}
              >
                Lobby Name
              </chakra.label>
              <Input
                id="lobby-name-input"
                placeholder="e.g. Iron Barrow"
                value={lobbyName}
                maxLength={40}
                onChange={(event) => onLobbyNameChange(event.target.value)}
                {...INPUT_STYLES}
              />
            </Box>

            <Box>
              <Text
                fontSize="xs"
                fontWeight="700"
                letterSpacing="0.06em"
                textTransform="uppercase"
                color={UI_TEXT.secondary}
                mb={2}
              >
                Max Players
              </Text>
              <HStack gap={2} flexWrap="wrap">
                {MAX_PLAYER_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    {...(maxPlayers === preset ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                    onClick={() => onMaxPlayersChange(preset)}
                  >
                    {preset}
                  </Button>
                ))}
              </HStack>
            </Box>

            <Button
              type="submit"
              size="lg"
              w="full"
              {...PRIMARY_BUTTON_STYLES}
              disabled={!hasPlayerName || !lobbyName.trim() || isSubmitting}
              loading={isSubmitting}
              loadingText="Creating Lobby..."
            >
              Host Lobby
            </Button>

            {!hasPlayerName && (
              <Text fontSize="xs" color={UI_TEXT.accent} textAlign="center" fontWeight="500">
                Enter your fighter name above to host or join a lobby.
              </Text>
            )}
          </Stack>
        </chakra.form>

        <Box
          p={6}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          backdropFilter="blur(14px)"
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.14)"
        >
          <Stack gap={5}>
            <Flex align="center" justify="space-between" flexWrap="wrap" gap={3}>
              <HStack gap={3}>
                <Heading
                  as="h2"
                  size="md"
                  fontFamily="var(--font-display)"
                  letterSpacing="0.06em"
                  color={UI_TEXT.heading}
                >
                  Active Lobbies
                </Heading>
                <Badge {...BADGE_STYLES.amber} borderWidth="1px" borderRadius="full" px={2.5}>
                  {lobbies.length}
                </Badge>
              </HStack>
              <Button
                size="sm"
                {...SECONDARY_BUTTON_STYLES}
                onClick={onRefresh}
                loading={isLoading}
                loadingText="Refreshing"
              >
                Refresh
              </Button>
            </Flex>

            {isLoading && lobbies.length === 0 ? (
              <Flex py={12} justify="center" align="center" gap={3}>
                <Spinner size="sm" color={UI_TEXT.accent} />
                <Text fontSize="sm" color={UI_TEXT.secondary}>
                  Scanning for open lobbies...
                </Text>
              </Flex>
            ) : lobbies.length === 0 ? (
              <Box
                py={12}
                px={6}
                textAlign="center"
                borderRadius="xl"
                border="1px dashed"
                borderColor={UI_BORDER.strong}
                bg={UI_SURFACE.cardMuted}
              >
                <Text fontWeight="600" color={UI_TEXT.primary} mb={1}>
                  No open lobbies yet
                </Text>
                <Text fontSize="sm" color={UI_TEXT.secondary}>
                  Host a new lobby on the left to gather fighters for battle.
                </Text>
              </Box>
            ) : (
              <Stack gap={3}>
                {lobbies.map((lobby) => {
                  const isFull = lobby.playerCount >= lobby.maxPlayers;
                  const isJoinable = lobby.phase === 'lobby' && !isFull;

                  return (
                    <Flex
                      key={lobby.roomId}
                      p={4}
                      borderRadius="xl"
                      border="1px solid"
                      borderColor={UI_BORDER.subtle}
                      bg={UI_SURFACE.card}
                      align={{ base: 'stretch', sm: 'center' }}
                      justify="space-between"
                      direction={{ base: 'column', sm: 'row' }}
                      gap={4}
                    >
                      <Stack gap={1}>
                        <HStack gap={2} flexWrap="wrap">
                          <Text fontWeight="700" fontSize="md" color={UI_TEXT.primary}>
                            {lobby.lobbyName}
                          </Text>
                          <Badge
                            size="sm"
                            borderWidth="1px"
                            {...(lobby.phase === 'lobby' ? BADGE_STYLES.green : BADGE_STYLES.amber)}
                          >
                            {lobby.phase === 'lobby' ? 'Lobby' : 'In Match'}
                          </Badge>
                        </HStack>
                        <Text fontSize="xs" color={UI_TEXT.secondary}>
                          Host: <Text as="span" color={UI_TEXT.primary} fontWeight="600">{lobby.hostName}</Text>
                          {' · '}
                          <Text as="span" fontFamily="monospace" color={UI_TEXT.muted}>
                            {lobby.roomId.slice(0, 8)}
                          </Text>
                        </Text>
                      </Stack>

                      <HStack gap={4} justify="space-between">
                        <Text fontSize="sm" fontWeight="700" color={UI_TEXT.primary} whiteSpace="nowrap">
                          {lobby.playerCount} / {lobby.maxPlayers}
                        </Text>
                        <Button
                          size="sm"
                          {...PRIMARY_BUTTON_STYLES}
                          disabled={!isJoinable || !hasPlayerName || isSubmitting}
                          onClick={() => onJoinLobby(lobby.roomId)}
                        >
                          {isFull ? 'Full' : lobby.phase !== 'lobby' ? 'Started' : 'Join'}
                        </Button>
                      </HStack>
                    </Flex>
                  );
                })}
              </Stack>
            )}
          </Stack>
        </Box>
      </Grid>
    </Stack>
  );
}
