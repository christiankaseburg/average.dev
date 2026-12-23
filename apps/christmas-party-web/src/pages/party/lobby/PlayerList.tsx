import { Badge, Box, Flex, Heading, IconButton, Stack, Text } from '@chakra-ui/react';
import { CHARACTER_REGISTRY, MAX_PLAYERS, isCharacterId } from '@average.dev/christmas-party-shared';
import type { PlayerView } from '../../../state/partyStore';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { GlassCard } from '../../../ui/GlassCard';

export interface PlayerListProps {
  players: readonly PlayerView[];
  selfSessionId: string;
  isLeader: boolean;
  onKick: (sessionId: string) => void;
}

function PlayerRow({
  player,
  isSelf,
  canKick,
  onKick,
}: {
  player: PlayerView;
  isSelf: boolean;
  canKick: boolean;
  onKick: (sessionId: string) => void;
}) {
  const character = isCharacterId(player.characterId) ? CHARACTER_REGISTRY[player.characterId] : null;
  return (
    <Flex
      as="li"
      listStyleType="none"
      align="center"
      gap="3"
      p="2"
      pr="3"
      bg="white"
      borderRadius="2xl"
      borderWidth="2px"
      borderColor={isSelf ? 'gold.400' : 'snow.300'}
      opacity={player.connected ? 1 : 0.7}
    >
      <CharacterAvatar characterId={player.characterId} size={48} />
      <Box flex="1" minW="0">
        <Flex align="center" gap="2" wrap="wrap">
          <Text fontWeight="700" color="pine.900" truncate maxW="full">
            {player.name}
            {isSelf ? ' (you)' : ''}
          </Text>
          {player.isLeader ? (
            <Badge colorPalette="gold" variant="solid" borderRadius="full" aria-label="Party leader">
              👑 Leader
            </Badge>
          ) : null}
          {player.connected ? null : (
            <Badge colorPalette="cranberry" variant="subtle" borderRadius="full">
              Offline
            </Badge>
          )}
        </Flex>
        <Text fontSize="sm" color="text.muted">
          {character ? character.displayName : 'Choosing a character…'}
        </Text>
      </Box>
      <Box
        fontSize="2xl"
        role="img"
        aria-label={player.isReady ? 'Ready' : 'Not ready'}
        title={player.isReady ? 'Ready' : 'Not ready'}
      >
        {player.isReady ? '✅' : '⏳'}
      </Box>
      {canKick ? (
        <IconButton
          aria-label={`Kick ${player.name}`}
          size="sm"
          variant="ghost"
          colorPalette="cranberry"
          borderRadius="full"
          onClick={() => onKick(player.sessionId)}
        >
          ✖
        </IconButton>
      ) : null}
    </Flex>
  );
}

export function PlayerList({ players, selfSessionId, isLeader, onKick }: PlayerListProps) {
  const emptySlots = Math.max(0, MAX_PLAYERS - players.length);
  return (
    <GlassCard as="section" aria-label="Players">
      <Heading size="xl" color="pine.800" mb="4">
        Players{' '}
        <Text as="span" color="text.muted" fontSize="lg">
          {players.length}/{MAX_PLAYERS}
        </Text>
      </Heading>
      <Stack as="ul" gap="2" p="0" m="0">
        {players.map((player) => (
          <PlayerRow
            key={player.sessionId}
            player={player}
            isSelf={player.sessionId === selfSessionId}
            canKick={isLeader && player.sessionId !== selfSessionId}
            onKick={onKick}
          />
        ))}
        {Array.from({ length: emptySlots }, (_, index) => (
          <Flex
            as="li"
            key={`empty-${index}`}
            listStyleType="none"
            align="center"
            justify="center"
            h="64px"
            borderRadius="2xl"
            borderWidth="2px"
            borderStyle="dashed"
            borderColor="snow.400"
            color="snow.600"
          >
            Waiting for a friend…
          </Flex>
        ))}
      </Stack>
    </GlassCard>
  );
}
