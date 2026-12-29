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
  isPauseOpen?: boolean;
  isTouchLayout?: boolean;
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

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Timber-and-bronze collapsible bottom-left chat and game event log matching
 * Desktop and Mobile Landscape gameplay HUD mockups. Pressing `Enter` outside
 * inputs focuses the message field; `Escape` inside blurs without opening Pause.
 */
export function ChatBox({
  messages,
  localPlayerName,
  activeFilter = 'all',
  unreadCount = 0,
  isOpen,
  isPauseOpen = false,
  isTouchLayout = false,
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

  useEffect(() => {
    if (!onSendMessage || isPauseOpen || typeof window === 'undefined') {
      return;
    }
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Enter' || event.repeat || isEditableElement(event.target)) {
        return;
      }
      if (!isOpen) {
        onToggleOpen();
      } else {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen, isPauseOpen, onSendMessage, onToggleOpen]);

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (!onSendMessage) {
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed) {
      inputRef.current?.blur();
      return;
    }
    onSendMessage(trimmed);
    setDraft('');
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation?.();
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
          minH="38px"
          px={3}
          bg="linear-gradient(180deg, rgba(64, 52, 40, 0.94) 0%, rgba(34, 27, 21, 0.94) 100%)"
          borderWidth="1.5px"
          borderColor="#9e7f54"
          color="#f6ebd6"
          boxShadow="0 6px 18px rgba(0, 0, 0, 0.45)"
          _hover={{
            borderColor: '#f2be54',
          }}
          aria-expanded={false}
          aria-label={unreadCount > 0 ? `Open chat (${unreadCount} unread)` : 'Open chat'}
          onClick={onToggleOpen}
        >
          <MessageSquare size={15} aria-hidden="true" />
          Chat
          {unreadCount > 0 && (
            <Badge
              bg="#e6a83a"
              color="#221504"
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
      className="palisade-chat-box"
      position="absolute"
      left="max(0.75rem, env(safe-area-inset-left, 0px))"
      bottom="max(0.75rem, env(safe-area-inset-bottom, 0px))"
      zIndex={15}
      w={{ base: 'min(42vw, 290px)', md: '356px' }}
      borderRadius="md"
      overflow="hidden"
      bg="rgba(26, 22, 18, 0.86)"
      borderWidth="2px"
      borderColor="#8a6c46"
      boxShadow="0 12px 32px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(217, 173, 102, 0.2)"
      backdropFilter="blur(8px)"
      pointerEvents="auto"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {/* Scrollable chat & event log */}
      <Stack
        ref={logRef}
        className="palisade-chat-log"
        role="log"
        aria-label="Game chat and events"
        aria-live="polite"
        h={{ base: '112px', md: '146px' }}
        overflowY="auto"
        gap={1}
        px={2.5}
        py={2}
      >
        {visibleMessages.length === 0 ? (
          <Text fontSize="xs" color="#bdb19b" fontStyle="italic">
            No messages yet.
          </Text>
        ) : (
          visibleMessages.map((entry) => {
            if (entry.kind === 'player') {
              return (
                <Text key={entry.id} fontSize="xs" color="#f3ebd8" lineHeight="1.35">
                  <Box
                    as="span"
                    color={entry.senderColor || '#f2c15a'}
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
                color={entry.kind === 'warning' ? '#ff9f96' : '#ddd1b8'}
                lineHeight="1.35"
              >
                {entry.kind === 'system' && (
                  <Box as="span" color="#e8b84b" fontWeight="700" mr={1}>
                    [System]
                  </Box>
                )}
                {entry.text}
              </Text>
            );
          })
        )}
      </Stack>

      {/* Message input bar */}
      {onSendMessage && (
        <Flex
          as="form"
          align="center"
          gap={1.5}
          px={2}
          py={1}
          borderTopWidth="1px"
          borderColor="rgba(166, 130, 78, 0.45)"
          bg="rgba(15, 13, 10, 0.85)"
          onSubmit={handleSubmit}
        >
          <Input
            ref={inputRef}
            size="xs"
            flex="1"
            minW="0"
            h="26px"
            px={1.5}
            bg="transparent"
            borderWidth="0"
            color="#f7efe0"
            placeholder={
              isTouchLayout ? 'Type a message...' : '[Enter] Type a message...'
            }
            _placeholder={{ color: '#a89c87' }}
            _focusVisible={{ outline: 'none', boxShadow: 'none' }}
            maxLength={MAX_CHAT_MESSAGE_LENGTH}
            value={draft}
            title={`Speaking as ${localPlayerName}`}
            aria-label="Chat message"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleInputKeyDown}
          />
          <Button
            type="submit"
            size="xs"
            minH="26px"
            minW="26px"
            px={1.5}
            variant="ghost"
            bg="transparent"
            color="#f2be54"
            _hover={{ bg: 'rgba(255, 255, 255, 0.1)' }}
            disabled={!draft.trim()}
            aria-label="Send message"
          >
            <Send size={13} aria-hidden="true" />
          </Button>
        </Flex>
      )}

      {/* Bottom filter tabs + hide toggle */}
      <Flex
        align="center"
        justify="space-between"
        gap={1}
        px={1.5}
        py={1}
        bg="linear-gradient(180deg, #4b3d2e 0%, #2f251b 100%)"
        borderTopWidth="1.5px"
        borderColor="#7c6240"
      >
        <HStack gap={1} role="group" aria-label="Chat filters">
          {FILTER_OPTIONS.map((option) => {
            const isSelected = activeFilter === option.id;
            return (
              <Button
                key={option.id}
                type="button"
                size="xs"
                minH="24px"
                px={2}
                fontSize="10px"
                fontWeight="800"
                letterSpacing="0.06em"
                textTransform="uppercase"
                variant="plain"
                bg={isSelected ? '#7a5a32' : 'transparent'}
                borderWidth="1px"
                borderColor={isSelected ? '#d4a650' : 'transparent'}
                color={isSelected ? '#fff6de' : '#d5c7af'}
                _hover={{ bg: isSelected ? '#7a5a32' : 'rgba(255,255,255,0.08)', color: '#fff6de' }}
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
          minH="24px"
          px={2}
          fontSize="10px"
          fontWeight="800"
          letterSpacing="0.06em"
          textTransform="uppercase"
          bg="rgba(22, 18, 14, 0.72)"
          borderWidth="1px"
          borderColor="#9e7f54"
          color="#f2e6cf"
          _hover={{ bg: '#6b4e2b', borderColor: '#f2be54' }}
          aria-expanded={true}
          aria-label="Hide chat"
          onClick={onToggleOpen}
        >
          Hide ▾
        </Button>
      </Flex>
    </Box>
  );
}
