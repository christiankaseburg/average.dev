import { Badge, Box, Button, Flex, Heading, Skeleton, Stack, Text } from '@chakra-ui/react';
import type { LobbySummary } from '@average.dev/christmas-party-shared';
import { GlassCard } from '../../ui/GlassCard';
import type { LobbyListState } from './useLobbyList';

export interface LobbyListCardProps {
  state: LobbyListState;
  joiningId: string | null;
  onJoin: (roomId: string) => void;
}

export function isLobbyJoinable(lobby: LobbySummary): boolean {
  return lobby.phase === 'lobby' && lobby.playerCount < lobby.maxPlayers;
}

function LobbyRow({
  lobby,
  joining,
  onJoin,
}: {
  lobby: LobbySummary;
  joining: boolean;
  onJoin: (roomId: string) => void;
}) {
  const inLobby = lobby.phase === 'lobby';
  const full = lobby.playerCount >= lobby.maxPlayers;
  return (
    <Flex
      as="li"
      listStyleType="none"
      align="center"
      gap="3"
      bg="white"
      borderRadius="2xl"
      p="3"
      borderWidth="2px"
      borderColor="snow.300"
    >
      <Box flex="1" minW="0">
        <Text fontWeight="700" fontSize="lg" color="pine.900" truncate>
          {lobby.lobbyName}
        </Text>
        <Flex gap="2" align="center" wrap="wrap" color="text.muted" fontSize="sm">
          <Text>👑 {lobby.leaderName}</Text>
          <Text aria-label={`${lobby.playerCount} of ${lobby.maxPlayers} players`}>
            👥 {lobby.playerCount}/{lobby.maxPlayers}
          </Text>
          <Badge colorPalette={inLobby ? 'pine' : 'gold'} variant="solid" borderRadius="full" px="2">
            {inLobby ? 'Lobby' : 'In game'}
          </Badge>
          {full && inLobby ? (
            <Badge colorPalette="cranberry" variant="subtle" borderRadius="full" px="2">
              Full
            </Badge>
          ) : null}
        </Flex>
      </Box>
      <Button
        colorPalette="cranberry"
        size="sm"
        aria-label={`Join ${lobby.lobbyName}`}
        disabled={!isLobbyJoinable(lobby) || joining}
        loading={joining}
        onClick={() => onJoin(lobby.roomId)}
      >
        Join
      </Button>
    </Flex>
  );
}

function LobbyListBody({ state, joiningId, onJoin }: LobbyListCardProps) {
  if (state.status === 'loading') {
    return (
      <Stack gap="3" aria-busy="true" aria-label="Loading parties">
        <Skeleton h="64px" borderRadius="2xl" />
        <Skeleton h="64px" borderRadius="2xl" />
      </Stack>
    );
  }
  if (state.status === 'error') {
    return (
      <Box textAlign="center" py="6" role="alert">
        <Text fontSize="4xl">🛷</Text>
        <Text fontWeight="700" color="cranberry.700" fontSize="lg">
          {state.serverReachable ? "Couldn't load the party list" : "Can't reach the party server"}
        </Text>
        <Text color="text.muted">
          {state.serverReachable
            ? "We'll keep trying every few seconds."
            : "Make sure the server is running. We'll keep trying."}
        </Text>
      </Box>
    );
  }
  if (state.lobbies.length === 0) {
    return (
      <Box textAlign="center" py="6">
        <Text fontSize="4xl">🎁</Text>
        <Text fontWeight="700" color="pine.800" fontSize="lg">
          No parties yet — host one!
        </Text>
      </Box>
    );
  }
  return (
    <Stack as="ul" gap="3" p="0" m="0" maxH={{ base: 'none', md: '52dvh' }} overflowY="auto">
      {state.lobbies.map((lobby) => (
        <LobbyRow key={lobby.roomId} lobby={lobby} joining={joiningId === lobby.roomId} onJoin={onJoin} />
      ))}
    </Stack>
  );
}

/** Presentational card listing joinable parties. */
export function LobbyListCard(props: LobbyListCardProps) {
  return (
    <GlassCard w="full" aria-label="Open parties">
      <Heading size="xl" color="pine.800" mb="4">
        🎄 Open parties
      </Heading>
      <LobbyListBody {...props} />
    </GlassCard>
  );
}
