import { Badge, Box, Button, Flex, HStack, Input, Stack, Text } from '@chakra-ui/react';
import { MessageSquare, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  MAX_CHAT_MESSAGE_LENGTH,
  type ChatMessageEventPayload,
} from '@average.dev/palisade-shared';

export type ChatFilter = 'all' | 'game' | 'chat';

const FILTER_OPTIONS: ReadonlyArray<{ id: ChatFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'game', label: 'Game' },
  { id: 'chat', label: 'Chat' },
];

export interface ChatBoxProps {
  messages: readonly ChatMessageEventPayload[];
  localPlayerName: string;
  activeFilter?: ChatFilter;
  unreadCount?: number;
  isOpen: boolean;
  onToggleOpen: () => void;
  onChangeFilter?: (filter: ChatFilter) => void;
  onSendMessage?: (text: string) => void;
}

function matchesFilter(entry: ChatMessageEventPayload, filter: ChatFilter): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'chat') {
    return entry.kind === 'player';
  }
  return entry.kind === 'system' || entry.kind === 'warning';
}

/**
 * Old School RuneScape-inspired collapsible bottom-left chat and game event log.
 * Displays player messages alongside system/warning events (join, leave, build rejections).
 */
export function ChatBox({
  messages,
  localPlayerName,
  activeFilter = 'all',
  unreadCount = 0,
  isOpen,
  onToggleOpen,
  onChangeFilter,
  onSendMessage,
}: ChatBoxProps) {
  const [draft, setDraft] = useState('');
  const logRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const visibleMessages = useMemo(
    () => messages.filter((entry) => matchesFilter(entry, activeFilter)),
    [activeFilter, messages]
  );

  useEffect(() => {
    if (isOpen && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [isOpen, visibleMessages.length]);

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (!onSendMessage) {
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }
    onSendMessage(trimmed);
    setDraft('');
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      inputRef.current?.blur();
    }
  };

  if (!isOpen) {
    return (
      <Box
        position="absolute"
        left="max(0.75rem, env(safe-area-inset-left, 0px))"
        bottom="max(0.75rem, env(safe-area-inset-bottom, 0px))"
        zIndex={15}
        pointerEvents="auto"
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onWheel={(event) => event.stopPropagation()}
      >
        <Button
          type="button"
          size="sm"
          minH="40px"
          px={3}
          bg="rgba(20, 18, 16, 0.9)"
          borderWidth="1px"
          borderColor="rgba(141, 91, 52, 0.75)"
          color="stone.50"
          backdropFilter="blur(10px)"
          _hover={{ bg: 'rgba(34, 30, 26, 0.96)', borderColor: 'banner.400' }}
          aria-expanded={false}
          aria-label={unreadCount > 0 ? `Open chat (${unreadCount} unread)` : 'Open chat'}
          onClick={onToggleOpen}
        >
          <MessageSquare size={15} aria-hidden="true" />
          Chat
          {unreadCount > 0 && (
            <Badge
              bg="banner.500"
              color="stone.900"
              fontSize="10px"
              px={1.5}
              py={0}
              borderRadius="full"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </Button>
      </Box>
    );
  }

  return (
    <Box
      position="absolute"
      left="max(0.75rem, env(safe-area-inset-left, 0px))"
      bottom="max(0.75rem, env(safe-area-inset-bottom, 0px))"
      zIndex={15}
      w={{ base: 'min(86vw, 320px)', md: '360px' }}
      borderRadius="lg"
      overflow="hidden"
      bg="rgba(20, 18, 16, 0.9)"
      borderWidth="1px"
      borderColor="rgba(141, 91, 52, 0.75)"
      boxShadow="0 16px 36px rgba(0, 0, 0, 0.55)"
      backdropFilter="blur(10px)"
      pointerEvents="auto"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {/* Scrollable chat & event log */}
      <Stack
        ref={logRef}
        role="log"
        aria-label="Game chat and events"
        aria-live="polite"
        h="156px"
        overflowY="auto"
        gap={1}
        px={2.5}
        py={2}
      >
        {visibleMessages.length === 0 ? (
          <Text fontSize="xs" color="stone.300" fontStyle="italic">
            No messages yet.
          </Text>
        ) : (
          visibleMessages.map((entry) => {
            if (entry.kind === 'player') {
              return (
                <Text key={entry.id} fontSize="xs" color="stone.50" lineHeight="1.35">
                  <Box
                    as="span"
                    color={entry.senderColor || 'banner.400'}
                    fontWeight="700"
                    mr={1}
                  >
                    {entry.senderName || 'Settler'}:
                  </Box>
                  {entry.text}
                </Text>
              );
            }
            return (
              <Text
                key={entry.id}
                fontSize="xs"
                color={entry.kind === 'warning' ? '#fca5a5' : 'stone.200'}
                lineHeight="1.35"
              >
                {entry.text}
              </Text>
            );
          })
        )}
      </Stack>

      {/* OSRS-style prompt input bar */}
      {onSendMessage && (
        <Flex
          as="form"
          align="center"
          gap={1.5}
          px={2.5}
          py={1.5}
          borderTopWidth="1px"
          borderColor="rgba(141, 91, 52, 0.45)"
          bg="rgba(12, 11, 10, 0.72)"
          onSubmit={handleSubmit}
        >
          <Text
            fontSize="xs"
            fontWeight="700"
            color="banner.400"
            whiteSpace="nowrap"
            maxW="110px"
            truncate
          >
            {localPlayerName}:
          </Text>
          <Input
            ref={inputRef}
            size="xs"
            flex="1"
            minW="0"
            h="28px"
            px={1.5}
            bg="transparent"
            borderWidth="0"
            color="stone.50"
            placeholder="Type a message..."
            _focusVisible={{ outline: 'none', boxShadow: 'none' }}
            maxLength={MAX_CHAT_MESSAGE_LENGTH}
            value={draft}
            aria-label="Chat message"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleInputKeyDown}
          />
          <Button
            type="submit"
            size="xs"
            minH="28px"
            minW="28px"
            px={1.5}
            variant="ghost"
            bg="transparent"
            color="banner.400"
            _hover={{ bg: 'whiteAlpha.150' }}
            disabled={!draft.trim()}
            aria-label="Send message"
          >
            <Send size={13} aria-hidden="true" />
          </Button>
        </Flex>
      )}

      {/* OSRS-style bottom filter tabs + hide button */}
      <Flex
        align="center"
        justify="space-between"
        gap={1}
        px={1.5}
        py={1}
        borderTopWidth="1px"
        borderColor="rgba(141, 91, 52, 0.45)"
        bg="rgba(26, 22, 18, 0.96)"
      >
        <HStack gap={1} role="group" aria-label="Chat filters">
          {FILTER_OPTIONS.map((option) => {
            const isSelected = activeFilter === option.id;
            return (
              <Button
                key={option.id}
                type="button"
                size="xs"
                minH="26px"
                px={2}
                fontSize="11px"
                variant={isSelected ? 'solid' : 'ghost'}
                bg={isSelected ? 'timber.600' : 'transparent'}
                color={isSelected ? 'stone.50' : 'stone.300'}
                _hover={{ bg: isSelected ? 'timber.500' : 'whiteAlpha.100', color: 'stone.50' }}
                aria-pressed={isSelected}
                onClick={() => {
                  if (isSelected) {
                    onToggleOpen();
                  } else {
                    onChangeFilter?.(option.id);
                  }
                }}
              >
                {option.label}
              </Button>
            );
          })}
        </HStack>

        <Button
          type="button"
          size="xs"
          minH="26px"
          px={2.5}
          fontSize="11px"
          bg="rgba(255, 255, 255, 0.06)"
          borderWidth="1px"
          borderColor="rgba(141, 91, 52, 0.55)"
          color="stone.100"
          _hover={{ bg: 'timber.600', color: 'stone.50', borderColor: 'banner.400' }}
          aria-expanded={true}
          aria-label="Hide chat"
          onClick={onToggleOpen}
        >
          Hide
        </Button>
      </Flex>
    </Box>
  );
}
