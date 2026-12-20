import { useState, type FormEvent, type RefObject } from 'react';
import {
  Box,
  Button,
  chakra,
  Flex,
  Heading,
  HStack,
  Input,
  Stack,
  Text,
} from '@chakra-ui/react';
import type {
  ChatMessagePayload,
  MatchPhase,
  PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';
import { ArenaScene } from '../../components/arena/ArenaScene';
import { GameHudOverlay } from './GameHudOverlay';

export interface GameRoomViewProps {
  roomId: string;
  lobbyName: string;
  phase: MatchPhase;
  maxPlayers: number;
  arenaSize: number;
  players: PlayerSnapshot[];
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  messages: ChatMessagePayload[];
  localSessionId: string;
  isHost: boolean;
  isConnected: boolean;
  disconnectedMessage: string | null;
  savedPlayerName: string;
  isRejoining: boolean;
  rejoinError: string | null;
  onSendChat: (text: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
  onRejoin: (playerName: string) => void;
  onBackToLobbies: () => void;
}

export function GameRoomView({
  roomId,
  lobbyName,
  phase,
  maxPlayers,
  arenaSize,
  players,
  playersRef,
  messages,
  localSessionId,
  isHost,
  isConnected,
  disconnectedMessage,
  savedPlayerName,
  isRejoining,
  rejoinError,
  onSendChat,
  onStartMatch,
  onLeave,
  onRejoin,
  onBackToLobbies,
}: GameRoomViewProps) {
  const [rejoinName, setRejoinName] = useState(savedPlayerName);

  const handleRejoinSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onRejoin(rejoinName);
  };

  if (!isConnected) {
    return (
      <Flex w="100vw" h="100vh" align="center" justify="center" p={6}>
        <Box
          w="full"
          maxW="lg"
          p={{ base: 6, md: 8 }}
          borderRadius="2xl"
          border="1px solid"
          borderColor="whiteAlpha.150"
          bg="rgba(18, 23, 34, 0.85)"
          backdropFilter="blur(14px)"
        >
          <Stack gap={5}>
            <Stack gap={1}>
              <Heading
                as="h1"
                size="lg"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color="#f6e3ba"
              >
                {disconnectedMessage ? 'Connection Lost' : 'Join Lobby'}
              </Heading>
              <Text fontSize="sm" color="whiteAlpha.700">
                {disconnectedMessage ??
                  `Enter your fighter name to join room ${roomId || '(unknown)'}.`}
              </Text>
            </Stack>

            {(rejoinError || disconnectedMessage) && (
              <Box
                role="alert"
                p={3}
                borderRadius="lg"
                border="1px solid"
                borderColor="red.500/40"
                bg="rgba(127, 29, 29, 0.25)"
              >
                <Text fontSize="sm" color="red.200">
                  {rejoinError ?? disconnectedMessage}
                </Text>
              </Box>
            )}

            <chakra.form
              onSubmit={handleRejoinSubmit}
              display="flex"
              flexDirection="column"
              gap={4}
            >
              <Box>
                <chakra.label
                  htmlFor="rejoin-name-input"
                  display="block"
                  fontSize="xs"
                  fontWeight="600"
                  letterSpacing="0.06em"
                  textTransform="uppercase"
                  color="whiteAlpha.700"
                  mb={1.5}
                >
                  Fighter Name
                </chakra.label>
                <Input
                  id="rejoin-name-input"
                  placeholder="Enter your fighter name"
                  value={rejoinName}
                  maxLength={24}
                  onChange={(event) => setRejoinName(event.target.value)}
                  bg="rgba(11, 14, 20, 0.85)"
                  borderColor="whiteAlpha.200"
                  color="whiteAlpha.950"
                />
              </Box>

              <HStack gap={3}>
                <Button
                  type="submit"
                  colorPalette="yellow"
                  flex={1}
                  disabled={!roomId || !rejoinName.trim() || isRejoining}
                  loading={isRejoining}
                  loadingText="Joining..."
                >
                  Join Room
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  borderColor="whiteAlpha.250"
                  color="whiteAlpha.850"
                  onClick={onBackToLobbies}
                >
                  Back to Lobbies
                </Button>
              </HStack>
            </chakra.form>
          </Stack>
        </Box>
      </Flex>
    );
  }

  return (
    <Box position="relative" w="100vw" h="100vh" overflow="hidden">
      <ArenaScene
        arenaSize={arenaSize}
        players={players}
        localSessionId={localSessionId}
        playersRef={playersRef}
      />
      <GameHudOverlay
        roomId={roomId}
        lobbyName={lobbyName}
        phase={phase}
        maxPlayers={maxPlayers}
        players={players}
        messages={messages}
        localSessionId={localSessionId}
        isHost={isHost}
        onSendChat={onSendChat}
        onStartMatch={onStartMatch}
        onLeave={onLeave}
      />
    </Box>
  );
}
