import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Badge,
  Box,
  Button,
  chakra,
  Container,
  Flex,
  Grid,
  Heading,
  HStack,
  Input,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  GAME_MODE_DEFINITIONS,
  getGameModeDefinition,
  type ChatMessagePayload,
  type GameType,
  type PlayerSnapshot,
  type SetGameSettingsPayload,
} from '@average.dev/barrowfolk-shared';
import type { AssetPreloadState } from '../../hooks/useAssetPreloader';
import {
  BADGE_STYLES,
  DANGER_BUTTON_STYLES,
  INPUT_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  SUCCESS_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';

const AVATAR_COLORS: readonly string[] = [
  '#b45309',
  '#0f766e',
  '#4338ca',
  '#be123c',
  '#15803d',
  '#7e22ce',
];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash + name.charCodeAt(i) * (i + 1)) % AVATAR_COLORS.length;
  }
  return AVATAR_COLORS[hash];
}

function formatMessageTime(timestamp: number): string {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface WaitingLobbyViewProps {
  roomId: string;
  lobbyName: string;
  gameType: GameType;
  maxPlayers: number;
  players: PlayerSnapshot[];
  localPlayer: PlayerSnapshot | null;
  messages: ChatMessagePayload[];
  localSessionId: string;
  isHost: boolean;
  preload: AssetPreloadState;
  onRetryPreload: () => void;
  onToggleReady: () => void;
  onSetGameSettings: (payload: SetGameSettingsPayload) => void;
  onKickPlayer: (targetSessionId: string) => void;
  onSendChat: (text: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export function WaitingLobbyView({
  roomId,
  lobbyName,
  gameType,
  maxPlayers,
  players,
  localPlayer,
  messages,
  localSessionId,
  isHost,
  preload,
  onRetryPreload,
  onToggleReady,
  onSetGameSettings,
  onKickPlayer,
  onSendChat,
  onStartMatch,
  onLeave,
}: WaitingLobbyViewProps) {
  const [chatDraft, setChatDraft] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length]);

  const handleChatSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatDraft('');
  };

  const allReady = players.length > 0 && players.every((p) => p.isReady);
  const readyCount = players.filter((p) => p.isReady).length;
  const localReady = Boolean(localPlayer?.isReady);
  const canReadyUp = preload.status === 'ready';
  const modeDef = getGameModeDefinition(gameType);
  const isOverCapacity = players.length > maxPlayers;
  const canStart = allReady && !isOverCapacity && players.length > 0;

  return (
    <Box
      w="100vw"
      h="100vh"
      overflowY="auto"
      bg={UI_SURFACE.pageBg}
      position="relative"
    >
      <Box
        position="absolute"
        top="-180px"
        left="50%"
        transform="translateX(-50%)"
        w="900px"
        h="420px"
        bg="radial-gradient(ellipse at center, rgba(255, 250, 235, 0.55) 0%, rgba(255, 250, 235, 0) 70%)"
        pointerEvents="none"
      />

      <Container maxW="6xl" py={{ base: 6, md: 10 }} position="relative" zIndex={1}>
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
              align={{ base: 'flex-start', md: 'center' }}
              justify="space-between"
              gap={4}
            >
              <Stack gap={2}>
                <HStack gap={3} flexWrap="wrap">
                  <Heading
                    as="h1"
                    fontFamily="var(--font-display)"
                    fontSize={{ base: '2xl', md: '3xl' }}
                    letterSpacing="0.06em"
                    color={UI_TEXT.heading}
                  >
                    {lobbyName}
                  </Heading>
                  <Badge
                    borderWidth="1px"
                    px={3}
                    py={1}
                    borderRadius="full"
                    {...(gameType === 'zombie_defense'
                      ? BADGE_STYLES.purple
                      : gameType === 'playground'
                        ? BADGE_STYLES.green
                        : BADGE_STYLES.blue)}
                    data-testid="waiting-lobby-game-type"
                  >
                    {modeDef.label}
                  </Badge>
                  <Badge {...BADGE_STYLES.green} borderWidth="1px" px={3} py={1} borderRadius="full">
                    Waiting Room
                  </Badge>
                </HStack>

                <HStack gap={3} flexWrap="wrap">
                  <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
                    ID: {roomId}
                  </Badge>
                  <Text fontSize="sm" fontWeight="700" color={UI_TEXT.primary}>
                    {players.length} / {maxPlayers} Players
                  </Text>
                  <Badge borderWidth="1px" {...(allReady ? BADGE_STYLES.green : BADGE_STYLES.amber)}>
                    {readyCount} / {players.length} Ready
                  </Badge>
                </HStack>
              </Stack>

              <HStack gap={2.5} flexWrap="wrap">
                <Button
                  {...(localReady ? SUCCESS_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                  disabled={!canReadyUp}
                  onClick={onToggleReady}
                >
                  {localReady ? 'Ready ✓ (Cancel)' : canReadyUp ? 'Ready Up' : 'Loading Assets…'}
                </Button>

                {isHost && (
                  <Button
                    {...PRIMARY_BUTTON_STYLES}
                    disabled={!canStart}
                    onClick={onStartMatch}
                  >
                    Start Match
                  </Button>
                )}

                <Button {...DANGER_BUTTON_STYLES} onClick={onLeave}>
                  Leave Lobby
                </Button>
              </HStack>
            </Flex>

            <Box mt={5}>
              <Flex justify="space-between" align="center" mb={1.5} gap={2} flexWrap="wrap">
                <Text fontSize="xs" fontWeight="600" color={UI_TEXT.secondary}>
                  {preload.status === 'ready'
                    ? `Game assets preloaded (${preload.loadedCount}/${preload.totalCount})`
                    : preload.status === 'error'
                      ? preload.error ?? 'Asset preload failed.'
                      : `Preloading 3D character assets (${preload.loadedCount}/${preload.totalCount})… ${preload.progressPercent}%`}
                </Text>
                {preload.status === 'error' && (
                  <Button size="xs" {...PRIMARY_BUTTON_STYLES} onClick={onRetryPreload}>
                    Retry Preload
                  </Button>
                )}
              </Flex>
              <Box
                w="full"
                h="8px"
                borderRadius="full"
                bg="rgba(92, 68, 42, 0.18)"
                overflow="hidden"
              >
                <Box
                  h="full"
                  w={`${preload.progressPercent}%`}
                  bg={
                    preload.status === 'ready'
                      ? '#2f5d3a'
                      : preload.status === 'error'
                        ? '#9b2c2c'
                        : '#b45309'
                  }
                  transition="width 180ms ease"
                />
              </Box>
              {isOverCapacity && (
                <Box
                  mt={3}
                  p={2.5}
                  borderRadius="lg"
                  border="1px solid"
                  borderColor={UI_BORDER.danger}
                  bg="#f8dada"
                  role="alert"
                  data-testid="over-capacity-warning"
                >
                  <Text fontSize="xs" fontWeight="700" color={UI_TEXT.danger}>
                    Too many players for {modeDef.label} ({players.length} / {maxPlayers}). Wait for players to leave or kick {players.length - maxPlayers} player(s) to start.
                  </Text>
                </Box>
              )}
              {isHost && !isOverCapacity && !allReady && (
                <Text fontSize="xs" color={UI_TEXT.accent} mt={2} fontWeight="500">
                  Waiting for all players to finish loading assets and click Ready Up before starting.
                </Text>
              )}

              {isHost && (
                <Flex
                  mt={4}
                  pt={4}
                  borderTop="1px solid"
                  borderColor={UI_BORDER.subtle}
                  direction={{ base: 'column', md: 'row' }}
                  align={{ base: 'flex-start', md: 'center' }}
                  justify="space-between"
                  gap={3}
                >
                  <HStack gap={2} flexWrap="wrap">
                    <Text fontSize="xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary}>
                      Mode:
                    </Text>
                    {GAME_MODE_DEFINITIONS.map((mode) => (
                      <Button
                        key={mode.id}
                        size="xs"
                        data-testid={`lobby-mode-${mode.id}`}
                        {...(gameType === mode.id ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                        onClick={() =>
                          onSetGameSettings({
                            gameType: mode.id,
                            maxPlayers: Math.min(maxPlayers, mode.maxPlayersCap),
                          })
                        }
                      >
                        {mode.label}
                      </Button>
                    ))}
                  </HStack>

                  <HStack gap={1.5} flexWrap="wrap">
                    <Text fontSize="xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary}>
                      Size:
                    </Text>
                    {modeDef.maxPlayersOptions.map((preset) => (
                      <Button
                        key={preset}
                        size="xs"
                        data-testid={`lobby-size-${preset}`}
                        {...(maxPlayers === preset ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                        onClick={() => onSetGameSettings({ maxPlayers: preset })}
                      >
                        {preset}
                      </Button>
                    ))}
                  </HStack>
                </Flex>
              )}
            </Box>
          </Box>

          <Grid templateColumns={{ base: '1fr', lg: '360px 1fr' }} gap={6} alignItems="stretch">
            <Box
              p={5}
              borderRadius="2xl"
              border="1px solid"
              borderColor={UI_BORDER.subtle}
              bg={UI_SURFACE.panel}
              backdropFilter="blur(14px)"
            >
              <Stack gap={4}>
                <HStack justify="space-between">
                  <Heading
                    as="h2"
                    size="md"
                    fontFamily="var(--font-display)"
                    letterSpacing="0.06em"
                    color={UI_TEXT.heading}
                  >
                    Warband
                  </Heading>
                  <Badge {...BADGE_STYLES.amber} borderWidth="1px" borderRadius="full" px={2.5}>
                    {players.length} / {maxPlayers}
                  </Badge>
                </HStack>

                <Separator borderColor={UI_BORDER.subtle} />

                <Stack gap={2.5}>
                  {players.map((player) => {
                    const isYou = player.sessionId === localSessionId;
                    const badgeStyle = !player.assetsLoaded
                      ? BADGE_STYLES.neutral
                      : player.isReady
                        ? BADGE_STYLES.green
                        : BADGE_STYLES.amber;
                    const badgeLabel = !player.assetsLoaded
                      ? 'Loading…'
                      : player.isReady
                        ? 'Ready'
                        : 'Not Ready';

                    return (
                      <Flex
                        key={player.sessionId}
                        p={3}
                        borderRadius="xl"
                        border="1px solid"
                        borderColor={isYou ? UI_BORDER.accent : UI_BORDER.subtle}
                        bg={UI_SURFACE.card}
                        align="center"
                        justify="space-between"
                        gap={3}
                      >
                        <HStack gap={3} minW={0}>
                          <Flex
                            w={9}
                            h={9}
                            borderRadius="full"
                            bg={getAvatarColor(player.name)}
                            align="center"
                            justify="center"
                            fontWeight="700"
                            fontSize="sm"
                            color="#ffffff"
                            flexShrink={0}
                          >
                            {player.name.slice(0, 1).toUpperCase()}
                          </Flex>
                          <Stack gap={0} minW={0}>
                            <Text fontWeight="700" fontSize="sm" color={UI_TEXT.primary} truncate>
                              {player.name}{' '}
                              {isYou && (
                                <Text as="span" fontWeight="500" color={UI_TEXT.secondary}>
                                  (You)
                                </Text>
                              )}
                            </Text>
                            {player.isHost && (
                              <Text fontSize="2xs" color={UI_TEXT.accent} fontWeight="700">
                                Lobby Host
                              </Text>
                            )}
                          </Stack>
                        </HStack>

                        <HStack gap={2} flexShrink={0}>
                          <Badge size="sm" borderWidth="1px" {...badgeStyle}>
                            {badgeLabel}
                          </Badge>
                          {isHost && !player.isHost && (
                            <Button
                              size="2xs"
                              {...DANGER_BUTTON_STYLES}
                              data-testid={`kick-player-${player.sessionId}`}
                              onClick={() => onKickPlayer(player.sessionId)}
                            >
                              Kick
                            </Button>
                          )}
                        </HStack>
                      </Flex>
                    );
                  })}
                </Stack>
              </Stack>
            </Box>

            <Flex
              direction="column"
              p={5}
              borderRadius="2xl"
              border="1px solid"
              borderColor={UI_BORDER.subtle}
              bg={UI_SURFACE.panel}
              backdropFilter="blur(14px)"
              minH="420px"
              maxH="560px"
            >
              <Heading
                as="h2"
                size="md"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color={UI_TEXT.heading}
                mb={4}
              >
                Lobby Chat
              </Heading>

              <Separator borderColor={UI_BORDER.subtle} mb={4} />

              <Stack flex={1} gap={2.5} overflowY="auto" pr={2} mb={4}>
                {messages.length === 0 ? (
                  <Text fontSize="sm" color={UI_TEXT.secondary} fontStyle="italic">
                    No messages yet. Say hello while assets load!
                  </Text>
                ) : (
                  messages.map((msg) => {
                    const isSystem = msg.senderSessionId === 'system';
                    const isSelf = msg.senderSessionId === localSessionId;

                    if (isSystem) {
                      return (
                        <Text key={msg.id} fontSize="xs" fontStyle="italic" color={UI_TEXT.accent} px={1}>
                          {msg.text}
                        </Text>
                      );
                    }

                    return (
                      <Box
                        key={msg.id}
                        p={3}
                        borderRadius="xl"
                        bg={UI_SURFACE.card}
                        border="1px solid"
                        borderColor={isSelf ? UI_BORDER.accent : UI_BORDER.subtle}
                      >
                        <HStack justify="space-between" mb={0.5}>
                          <Text fontSize="xs" fontWeight="700" color={isSelf ? UI_TEXT.accent : UI_TEXT.primary}>
                            {msg.senderName}
                          </Text>
                          <Text fontSize="2xs" color={UI_TEXT.muted}>
                            {formatMessageTime(msg.timestamp)}
                          </Text>
                        </HStack>
                        <Text fontSize="sm" color={UI_TEXT.primary} wordBreak="break-word">
                          {msg.text}
                        </Text>
                      </Box>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </Stack>

              <chakra.form display="flex" gap={2.5} onSubmit={handleChatSubmit}>
                <Input
                  aria-label="Chat message"
                  placeholder="Type a message..."
                  value={chatDraft}
                  maxLength={280}
                  onChange={(event) => setChatDraft(event.target.value)}
                  {...INPUT_STYLES}
                />
                <Button type="submit" {...PRIMARY_BUTTON_STYLES} disabled={!chatDraft.trim()}>
                  Send
                </Button>
              </chakra.form>
            </Flex>
          </Grid>
        </Stack>
      </Container>
    </Box>
  );
}
