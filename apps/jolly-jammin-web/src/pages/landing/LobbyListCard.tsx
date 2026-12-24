import { Badge, Box, Button, Flex, Grid, Heading, Skeleton, Stack, Text } from '@chakra-ui/react';
import type { LobbySummary } from '@average.dev/jolly-jammin-shared';
import { getSeasonTheme, type SeasonId, type SeasonListTheme } from '../../season/season';
import { GameIcon } from '../../ui/GameIcon';
import type { LobbyListState } from './useLobbyList';

export interface LobbyListCardProps {
  state: LobbyListState;
  joiningId: string | null;
  season?: SeasonId;
  refreshing?: boolean;
  onRefresh?: () => void;
  onJoin: (roomId: string) => void;
}

export function isLobbyJoinable(lobby: LobbySummary): boolean {
  return lobby.phase === 'lobby' && lobby.playerCount < lobby.maxPlayers;
}

function getCountPillLabel(state: LobbyListState): string | null {
  if (state.status !== 'ready') return null;
  const openCount = state.lobbies.filter(isLobbyJoinable).length;
  if (openCount === 0 && state.lobbies.length > 0) {
    return `${state.lobbies.length} IN GAME`;
  }
  return `${openCount} ${openCount === 1 ? 'OPEN LOBBY' : 'OPEN LOBBIES'}`;
}

function PlayerSlotDots({
  count,
  max,
  theme,
}: {
  count: number;
  max: number;
  theme: SeasonListTheme;
}) {
  return (
    <Flex align="center" gap="1.5" mt="0.5">
      {Array.from({ length: max }, (_, index) => {
        const filled = index < count;
        return (
          <Box
            key={index}
            w="10px"
            h="10px"
            borderRadius="full"
            flexShrink={0}
            data-testid="player-slot-dot"
            data-filled={String(filled)}
            style={
              filled
                ? { backgroundColor: theme.slotColors[index % theme.slotColors.length] }
                : { border: `1.5px solid ${theme.emptyDotBorder}`, backgroundColor: 'transparent' }
            }
          />
        );
      })}
    </Flex>
  );
}

function LobbyRow({
  lobby,
  joining,
  theme,
  onJoin,
}: {
  lobby: LobbySummary;
  joining: boolean;
  theme: SeasonListTheme;
  onJoin: (roomId: string) => void;
}) {
  const inLobby = lobby.phase === 'lobby';
  const full = lobby.playerCount >= lobby.maxPlayers;
  const joinable = isLobbyJoinable(lobby);
  const ctaLabel = !inLobby ? 'IN GAME' : full ? 'FULL' : 'JOIN PARTY';

  return (
    <Grid
      as="li"
      listStyleType="none"
      templateColumns={{ base: '1fr', md: 'minmax(0, 1.25fr) minmax(0, 1fr) auto auto' }}
      alignItems="center"
      gap={{ base: '2.5', md: '3' }}
      bg="white"
      borderRadius="2xl"
      px={{ base: '3', md: '4' }}
      py="3"
      borderWidth="1.5px"
      boxShadow="0 4px 12px -6px rgba(24, 67, 94, 0.16)"
      style={{ borderColor: theme.rowBorder }}
    >
      {/* Party name pill */}
      <Flex align="center" gap="2" minW="0">
        <Box
          display="inline-flex"
          alignItems="center"
          maxW="full"
          px="3.5"
          py="1.5"
          borderRadius="full"
          borderWidth="1.5px"
          style={{
            backgroundColor: theme.pillBg,
            borderColor: theme.pillBorder,
            color: theme.pillText,
          }}
        >
          <Text fontWeight="800" fontSize="sm" truncate>
            {lobby.lobbyName}
          </Text>
        </Box>
        {!inLobby ? (
          <Badge colorPalette="gold" variant="solid" borderRadius="full" px="2" flexShrink={0}>
            In game
          </Badge>
        ) : full ? (
          <Badge colorPalette="cranberry" variant="subtle" borderRadius="full" px="2" flexShrink={0}>
            Full
          </Badge>
        ) : null}
      </Flex>

      {/* Host badge */}
      <Flex align="center" gap="2.5" minW="0">
        <Flex
          align="center"
          justify="center"
          w="38px"
          h="38px"
          borderRadius="full"
          borderWidth="1.5px"
          flexShrink={0}
          style={{
            backgroundColor: theme.pillBg,
            borderColor: theme.pillBorder,
          }}
        >
          <GameIcon name="crown" size={20} />
        </Flex>
        <Box minW="0" lineHeight="1.15">
          <Text fontSize="10px" fontWeight="700" letterSpacing="0.06em" color="text.muted">
            HOST:
          </Text>
          <Text fontSize="sm" fontWeight="800" color="pine.900" truncate>
            {lobby.leaderName}
          </Text>
        </Box>
      </Flex>

      {/* Player count and slot dots */}
      <Flex align="center" gap="2.5" flexShrink={0}>
        <GameIcon name="players" size={22} />
        <Box lineHeight="1.15">
          <Text
            fontSize="xs"
            fontWeight="800"
            letterSpacing="0.03em"
            color="pine.900"
            whiteSpace="nowrap"
            aria-label={`${lobby.playerCount} of ${lobby.maxPlayers} players`}
          >
            {lobby.playerCount}/{lobby.maxPlayers} PLAYERS
          </Text>
          <PlayerSlotDots count={lobby.playerCount} max={lobby.maxPlayers} theme={theme} />
        </Box>
      </Flex>

      {/* Join CTA */}
      <Button
        colorPalette="pine"
        size="sm"
        minH="40px"
        px="5"
        borderRadius="full"
        fontWeight="800"
        letterSpacing="0.03em"
        boxShadow={joinable ? '0 3px 0 #1F6F43' : undefined}
        w={{ base: 'full', md: 'auto' }}
        whiteSpace="nowrap"
        aria-label={`Join ${lobby.lobbyName}`}
        disabled={!joinable || joining}
        loading={joining}
        onClick={() => onJoin(lobby.roomId)}
      >
        {ctaLabel}
        {joinable ? <GameIcon name="arrow_right" size={16} /> : null}
      </Button>
    </Grid>
  );
}

function LobbyListBody({
  state,
  joiningId,
  season = 'winter',
  theme,
  onJoin,
}: {
  state: LobbyListState;
  joiningId: string | null;
  season: SeasonId;
  theme: SeasonListTheme;
  onJoin: (roomId: string) => void;
}) {
  if (state.status === 'loading') {
    return (
      <Stack gap="2.5" aria-busy="true" aria-label="Loading parties">
        <Skeleton h="64px" borderRadius="2xl" />
        <Skeleton h="64px" borderRadius="2xl" />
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
    <Stack as="ul" gap="2.5" p="0" m="0" maxH={{ base: 'none', md: '52dvh' }} overflowY="auto">
      {state.lobbies.map((lobby) => (
        <LobbyRow
          key={lobby.roomId}
          lobby={lobby}
          joining={joiningId === lobby.roomId}
          theme={theme}
          onJoin={onJoin}
        />
      ))}
    </Stack>
  );
}

/** Seasonally styled Active Parties tray rendered directly inside the landing card. */
export function LobbyListCard({
  state,
  joiningId,
  season = 'winter',
  refreshing = false,
  onRefresh,
  onJoin,
}: LobbyListCardProps) {
  const theme = getSeasonTheme(season).list;
  const countLabel = getCountPillLabel(state);

  return (
    <Box
      as="section"
      aria-label="Active parties"
      data-testid="lobby-list-card"
      data-season={season}
      w="full"
      borderRadius="2xl"
      borderWidth="2px"
      p={{ base: '3', md: '4' }}
      style={{
        backgroundColor: theme.trayBg,
        borderColor: theme.trayBorder,
      }}
    >
      <Grid
        templateColumns={{ base: '1fr auto', sm: '1fr auto 1fr' }}
        alignItems="center"
        gap="2"
        mb="3.5"
      >
        <Box display={{ base: 'none', sm: 'block' }} />
        <Flex align="center" justify={{ base: 'flex-start', sm: 'center' }} gap="2" wrap="wrap">
          <Heading
            as="h2"
            size="md"
            fontWeight="800"
            letterSpacing="0.04em"
            style={{ color: theme.headingColor }}
          >
            ACTIVE PARTIES
          </Heading>
          {countLabel ? (
            <Box
              as="span"
              display="inline-flex"
              alignItems="center"
              px="2.5"
              py="0.5"
              borderRadius="full"
              borderWidth="1.5px"
              fontSize="11px"
              fontWeight="800"
              letterSpacing="0.04em"
              whiteSpace="nowrap"
              style={{
                backgroundColor: theme.countBg,
                borderColor: theme.countBorder,
                color: theme.countText,
              }}
            >
              {countLabel}
            </Box>
          ) : null}
        </Flex>
        <Flex justify="flex-end">
          {onRefresh ? (
            <Button
              size="sm"
              minH="36px"
              px="3.5"
              fontSize="xs"
              variant="outline"
              colorPalette="pine"
              bg="white"
              loading={refreshing}
              disabled={refreshing || state.status === 'loading'}
              aria-label="Refresh parties"
              onClick={onRefresh}
            >
              <GameIcon name="repeat" size={15} />
              Refresh
            </Button>
          ) : null}
        </Flex>
      </Grid>

      <LobbyListBody
        state={state}
        joiningId={joiningId}
        season={season}
        theme={theme}
        onJoin={onJoin}
      />
    </Box>
  );
}
