import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Badge,
  Box,
  Button,
  chakra,
  Flex,
  Heading,
  HStack,
  Input,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react';
import type {
  ChatMessagePayload,
  MatchPhase,
  PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';

function formatMessageTime(timestamp: number): string {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface GameHudOverlayProps {
  roomId: string;
  lobbyName: string;
  phase: MatchPhase;
  maxPlayers: number;
  players: PlayerSnapshot[];
  messages: ChatMessagePayload[];
  localSessionId: string;
  isHost: boolean;
  onSendChat: (text: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export function GameHudOverlay({
  roomId,
  lobbyName,
  phase,
  maxPlayers,
  players,
  messages,
  localSessionId,
  isHost,
  onSendChat,
  onStartMatch,
  onLeave,
}: GameHudOverlayProps) {
  const [chatDraft, setChatDraft] = useState('');
  const [isChatOpen, setIsChatOpen] = useState(true);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isChatOpen) return;
    chatEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, isChatOpen]);

  const handleChatSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatDraft('');
  };

  return (
    <Box
      position="absolute"
      inset={0}
      pointerEvents="none"
      zIndex={10}
      p={{ base: 3, md: 4 }}
      display="flex"
      flexDirection="column"
      justifyContent="space-between"
    >
      {/* Top HUD Bar */}
      <Flex align="flex-start" justify="space-between" gap={3} flexWrap="wrap">
        <Box
          pointerEvents="auto"
          px={4}
          py={3}
          borderRadius="xl"
          border="1px solid"
          borderColor="whiteAlpha.150"
          bg="rgba(11, 14, 20, 0.78)"
          backdropFilter="blur(12px)"
          maxW="md"
        >
          <Stack gap={2}>
            <HStack gap={2.5} flexWrap="wrap">
              <Heading
                as="h1"
                size="md"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color="#f6e3ba"
              >
                {lobbyName}
              </Heading>
              <Badge
                colorPalette={phase === 'lobby' ? 'green' : 'yellow'}
                variant="subtle"
                borderRadius="full"
                px={2.5}
              >
                {phase === 'lobby' ? 'Waiting in Lobby' : 'In Match'}
              </Badge>
            </HStack>

            <HStack gap={3} flexWrap="wrap">
              <Badge
                variant="outline"
                borderColor="whiteAlpha.200"
                color="whiteAlpha.700"
                fontFamily="monospace"
                size="sm"
              >
                ID: {roomId}
              </Badge>
              <Text fontSize="xs" fontWeight="600" color="whiteAlpha.850">
                {players.length} / {maxPlayers} Players
              </Text>
            </HStack>

            <HStack gap={1.5} flexWrap="wrap">
              {players.map((player) => {
                const isYou = player.sessionId === localSessionId;
                return (
                  <Badge
                    key={player.sessionId}
                    size="sm"
                    variant={isYou ? 'solid' : 'subtle'}
                    colorPalette={player.isHost ? 'yellow' : isYou ? 'blue' : 'gray'}
                  >
                    {player.name}
                    {player.isHost ? ' (Host)' : ''}
                  </Badge>
                );
              })}
            </HStack>
          </Stack>
        </Box>

        <HStack pointerEvents="auto" gap={2} flexWrap="wrap">
          {isHost && phase === 'lobby' && (
            <Button size="sm" colorPalette="yellow" onClick={onStartMatch}>
              Start Match
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            colorPalette="red"
            bg="rgba(11, 14, 20, 0.78)"
            borderColor="red.400/50"
            color="red.200"
            onClick={onLeave}
          >
            Leave Lobby
          </Button>
        </HStack>
      </Flex>

      {/* Bottom HUD Row */}
      <Flex align="flex-end" justify="space-between" gap={3} flexWrap="wrap">
        {/* Bottom-Left: Collapsible Lobby Chat */}
        <Box
          pointerEvents="auto"
          w={{ base: 'full', sm: '340px' }}
          borderRadius="xl"
          border="1px solid"
          borderColor="whiteAlpha.150"
          bg="rgba(11, 14, 20, 0.78)"
          backdropFilter="blur(12px)"
          p={3}
        >
          <Flex align="center" justify="space-between" mb={isChatOpen ? 2 : 0}>
            <Text
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.06em"
              textTransform="uppercase"
              color="#f3c97b"
            >
              Lobby Chat
            </Text>
            <Button
              size="xs"
              variant="ghost"
              color="whiteAlpha.700"
              onClick={() => setIsChatOpen((prev) => !prev)}
            >
              {isChatOpen ? 'Hide' : `Show (${messages.length})`}
            </Button>
          </Flex>

          {isChatOpen && (
            <Stack gap={2}>
              <Separator borderColor="whiteAlpha.100" />
              <Stack maxH="150px" overflowY="auto" gap={1.5} pr={1}>
                {messages.length === 0 ? (
                  <Text fontSize="xs" color="whiteAlpha.500" fontStyle="italic">
                    No messages yet.
                  </Text>
                ) : (
                  messages.map((msg) => {
                    const isSystem = msg.senderSessionId === 'system';
                    if (isSystem) {
                      return (
                        <Text
                          key={msg.id}
                          fontSize="xs"
                          fontStyle="italic"
                          color="yellow.200/75"
                        >
                          {msg.text}
                        </Text>
                      );
                    }
                    return (
                      <Box key={msg.id} fontSize="xs" color="whiteAlpha.900">
                        <Text as="span" fontWeight="700" color="#f3c97b">
                          {msg.senderName}
                        </Text>{' '}
                        <Text as="span" color="whiteAlpha.500" fontSize="2xs">
                          {formatMessageTime(msg.timestamp)}
                        </Text>
                        <Text wordBreak="break-word">{msg.text}</Text>
                      </Box>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </Stack>

              <chakra.form display="flex" gap={2} onSubmit={handleChatSubmit}>
                <Input
                  size="sm"
                  aria-label="Chat message"
                  placeholder="Type a message..."
                  value={chatDraft}
                  maxLength={280}
                  onChange={(event) => setChatDraft(event.target.value)}
                  bg="rgba(18, 23, 34, 0.9)"
                  borderColor="whiteAlpha.200"
                  color="whiteAlpha.950"
                  _placeholder={{ color: 'whiteAlpha.450' }}
                />
                <Button
                  size="sm"
                  type="submit"
                  colorPalette="yellow"
                  disabled={!chatDraft.trim()}
                >
                  Send
                </Button>
              </chakra.form>
            </Stack>
          )}
        </Box>

        {/* Bottom-Right: Controls Hint */}
        <Box
          pointerEvents="auto"
          px={3.5}
          py={2}
          borderRadius="xl"
          border="1px solid"
          borderColor="whiteAlpha.150"
          bg="rgba(11, 14, 20, 0.78)"
          backdropFilter="blur(12px)"
          display={{ base: 'none', sm: 'block' }}
        >
          <HStack gap={3} fontSize="xs" color="whiteAlpha.800">
            <Text>
              <Text as="span" fontFamily="monospace" fontWeight="700" color="#f3c97b">
                W A S D
              </Text>{' '}
              Move
            </Text>
            <Text color="whiteAlpha.300">|</Text>
            <Text>
              <Text as="span" fontFamily="monospace" fontWeight="700" color="#f3c97b">
                Space
              </Text>{' '}
              Jump
            </Text>
          </HStack>
        </Box>
      </Flex>
    </Box>
  );
}
