import { Badge, Box, Flex, HStack, Stack, Text, chakra } from '@chakra-ui/react';
import { ChevronDown, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { PalisadeButton, PalisadePanel } from '../../../components/ui';

// TO DO: connect to backend data source
export interface DummyFriendEntry {
  id: string;
  name: string;
  statusText: string;
  isOnline: boolean;
}

const DUMMY_FRIENDS: readonly DummyFriendEntry[] = [
  { id: 'f1', name: 'Archon_Alex', statusText: 'In Lobby', isOnline: true },
  { id: 'f2', name: 'HelenOfTroy', statusText: 'Playing Wilderness', isOnline: true },
  { id: 'f3', name: 'Mycenaean_Leo', statusText: 'In Lobby', isOnline: true },
  { id: 'f4', name: 'Achilles_99', statusText: 'Offline', isOnline: false },
  { id: 'f5', name: 'Odysseus_X', statusText: 'Offline', isOnline: false },
  { id: 'f6', name: 'Athena_Gamer', statusText: 'Offline', isOnline: false },
  { id: 'f7', name: 'Hector_V', statusText: 'Offline', isOnline: false },
  { id: 'f8', name: 'Penelope_P', statusText: 'Offline', isOnline: false },
];

export interface FriendsPanelProps {
  onPlaceholderAction?: (message: string) => void;
}

/**
 * Friends sidebar matching the Find Games reference layout.
 * TO DO: connect to backend data source
 */
export function FriendsPanel({ onPlaceholderAction }: FriendsPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [todoNotice, setTodoNotice] = useState('');

  const onlineFriends = DUMMY_FRIENDS.filter((friend) => friend.isOnline);
  const offlineFriends = DUMMY_FRIENDS.filter((friend) => !friend.isOnline);

  const notifyTodo = (label: string): void => {
    const message = `${label} — TO DO: connect to backend data source`;
    setTodoNotice(message);
    onPlaceholderAction?.(message);
  };

  return (
    <PalisadePanel
      variant="stone"
      title={`Friends (${onlineFriends.length} Online)`}
      cornerStyle="laurel"
      showBanners={true}
      showLaurels={true}
      p={{ base: 3.5, md: 4 }}
      w="full"
    >
      <Stack gap={2}>
        {/* Explicit TODO banner per product requirements */}
        <Box
          role="note"
          px={3}
          py={2}
          borderRadius="md"
          borderWidth="1px"
          borderStyle="dashed"
          borderColor="var(--palisade-gold-bottom)"
          bg="var(--palisade-panel-recessed)"
        >
          <HStack gap={2} flexWrap="wrap">
            <Badge
              bg="var(--palisade-gold-top)"
              color="var(--palisade-gold-text)"
              fontSize="10px"
              fontWeight="800"
              px={2}
              py={0.5}
              borderRadius="sm"
            >
              PLACEHOLDER
            </Badge>
            <Text fontSize="xs" fontWeight="600" color="var(--palisade-text)">
              TO DO: connect to backend data source
            </Text>
          </HStack>
        </Box>

        {/* Online Friends */}
        <Stack gap={1.5}>
          <HStack gap={1.5}>
            <Users size={13} aria-hidden="true" />
            <Text
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.1em"
              textTransform="uppercase"
              color="var(--palisade-text-muted)"
            >
              Online
            </Text>
          </HStack>

          {onlineFriends.map((friend) => {
            const isOpen = expandedId === friend.id;
            return (
              <Box
                key={friend.id}
                position="relative"
                borderRadius="lg"
                bg="var(--palisade-row-bg)"
                borderWidth="1px"
                borderColor="var(--palisade-panel-border)"
                px={3}
                py={2}
              >
                <Flex align="center" justify="space-between" gap={2}>
                  <Box minW="0">
                    <HStack gap={2}>
                      <Box
                        w="8px"
                        h="8px"
                        borderRadius="full"
                        bg="#3da35d"
                        flexShrink={0}
                      />
                      <Text
                        fontSize="sm"
                        fontWeight="700"
                        color="var(--palisade-text)"
                        truncate
                      >
                        {friend.name}
                      </Text>
                    </HStack>
                    <Text fontSize="xs" color="var(--palisade-text-muted)" pl={4}>
                      {friend.statusText}
                    </Text>
                  </Box>

                  <chakra.button
                    type="button"
                    aria-label={`Actions for ${friend.name}`}
                    aria-expanded={isOpen}
                    display="inline-flex"
                    alignItems="center"
                    justifyContent="center"
                    w="32px"
                    h="32px"
                    borderRadius="md"
                    borderWidth="1px"
                    borderColor="var(--palisade-panel-border)"
                    bg="var(--palisade-panel-recessed)"
                    color="var(--palisade-text)"
                    cursor="pointer"
                    onClick={() =>
                      setExpandedId((prev) => (prev === friend.id ? null : friend.id))
                    }
                  >
                    <ChevronDown size={15} aria-hidden="true" />
                  </chakra.button>
                </Flex>

                {isOpen && (
                  <Stack
                    gap={1}
                    mt={2}
                    pt={2}
                    borderTopWidth="1px"
                    borderColor="var(--palisade-panel-border)"
                  >
                    <PalisadeButton
                      size="xs"
                      variant="gold"
                      w="full"
                      minH="34px"
                      onClick={() => notifyTodo(`Join ${friend.name}`)}
                    >
                      Join Game
                    </PalisadeButton>
                    <PalisadeButton
                      size="xs"
                      variant="stone"
                      w="full"
                      minH="34px"
                      onClick={() => notifyTodo(`Invite ${friend.name}`)}
                    >
                      Invite
                    </PalisadeButton>
                  </Stack>
                )}
              </Box>
            );
          })}
        </Stack>

        {/* Divider */}
        <Box
          aria-hidden="true"
          h="1px"
          bg="var(--palisade-panel-border)"
          opacity={0.65}
          my={1}
        />

        {/* Offline Friends */}
        <Stack gap={1.5}>
          <Text
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.1em"
            textTransform="uppercase"
            color="var(--palisade-text-muted)"
          >
            Offline ({offlineFriends.length})
          </Text>
          {offlineFriends.map((friend) => (
            <Flex
              key={friend.id}
              align="center"
              justify="space-between"
              px={2.5}
              py={1.5}
              borderRadius="md"
              color="var(--palisade-text-muted)"
              fontSize="sm"
            >
              <Text truncate>{friend.name}</Text>
              <Text fontSize="xs" opacity={0.85}>
                ● Offline
              </Text>
            </Flex>
          ))}
        </Stack>

        {todoNotice && (
          <Text
            role="status"
            fontSize="xs"
            fontWeight="600"
            color="var(--palisade-heading-accent)"
            textAlign="center"
          >
            {todoNotice}
          </Text>
        )}

        <PalisadeButton
          type="button"
          variant="stone"
          size="sm"
          w="full"
          minH="40px"
          onClick={() => notifyTodo('Add Friend')}
        >
          <UserPlus size={15} aria-hidden="true" />
          Add Friend
        </PalisadeButton>
      </Stack>
    </PalisadePanel>
  );
}
