import { Badge, Box, Button, Flex, Skeleton, Stack, Text } from '@chakra-ui/react';
import type { LobbySummary } from '@average.dev/jolly-jammin-shared';
import type { SeasonId } from '../../season/season';
import { GameIcon } from '../../ui/GameIcon';
import { SectionCard } from '../../ui/LobbyPrimitives';
import type { LobbyListState } from './useLobbyList';

export interface LobbyListCardProps {
  state: LobbyListState;
  joiningId: string | null;
  season?: SeasonId;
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
      p="3.5"
      borderWidth="2px"
      borderColor="snow.300"
      boxShadow="sm"
    >
      <Box flex="1" minW="0">
        <Text fontWeight="700" fontSize="lg" color="pine.900" truncate>
          {lobby.lobbyName}
        </Text>
        <Flex gap="2.5" align="center" wrap="wrap" color="text.muted" fontSize="sm" mt="0.5">
          <Flex align="center" gap="1">
            <GameIcon name="crown" size={16} />
            <Text>{lobby.leaderName}</Text>
          </Flex>
          <Flex align="center" gap="1" aria-label={`${lobby.playerCount} of ${lobby.maxPlayers} players`}>
            <GameIcon name="players" size={16} />
            <Text>
              {lobby.playerCount}/{lobby.maxPlayers}
            </Text>
          </Flex>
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
        colorPalette="pine"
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

function LobbyListBody({ state, joiningId, season = 'winter', onJoin }: LobbyListCardProps) {
  if (state.status === 'loading') {
    return (
      <Stack gap="3" aria-busy="true" aria-label="Loading parties">
        <Skeleton h="68px" borderRadius="2xl" />
        <Skeleton h="68px" borderRadius="2xl" />
      </Stack>
    );
  }
  if (state.status === 'error') {
    return (
      <Stack align="center" textAlign="center" py="6" gap="2" role="alert">
        <GameIcon name="sleigh_race" size={44} />
        <Text fontWeight="700" color="cranberry.700" fontSize="lg">
          {state.serverReachable ? "Couldn't load the party list" : "Can't reach the party server"}
        </Text>
        <Text color="text.muted">
          {state.serverReachable
            ? "We'll keep trying every few seconds."
            : "Make sure the server is running. We'll keep trying."}
        </Text>
      </Stack>
    );
  }
  if (state.lobbies.length === 0) {
    return (
      <Stack align="center" textAlign="center" py="6" gap="2">
        <GameIcon name="season_emblem" season={season} size={46} />
        <Text fontWeight="700" color="pine.800" fontSize="lg">
          No parties yet — host one!
        </Text>
        <Text fontSize="sm" color="text.muted">
          Tap Host Game to invite your friends and start playing.
        </Text>
      </Stack>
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
export function LobbyListCard({ season = 'winter', ...props }: LobbyListCardProps) {
  return (
    <SectionCard
      w="full"
      title="Open parties"
      icon="players"
      season={season}
      subtitle="Jump into a friend's room or start your own!"
      aria-label="Open parties"
    >
      <LobbyListBody season={season} {...props} />
    </SectionCard>
  );
}
