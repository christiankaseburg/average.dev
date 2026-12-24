import { Badge, Box, Flex, IconButton, SimpleGrid, Text } from '@chakra-ui/react';
import {
  CHARACTER_REGISTRY,
  MAX_PLAYERS,
  isCharacterId,
  type ConnectionHealth,
} from '@average.dev/jolly-jammin-shared';
import type { PlayerView } from '../../../state/partyStore';
import { GameIcon } from '../../../ui/GameIcon';
import { PlayerBadgeRow, SectionCard } from '../../../ui/LobbyPrimitives';

export interface PlayerListProps {
  players: readonly PlayerView[];
  selfSessionId: string;
  isLeader: boolean;
  onKick: (sessionId: string) => void;
  onTransferLeader?: (sessionId: string) => void;
}

const CONNECTION_META: Readonly<Record<ConnectionHealth, { color: string; label: string }>> = {
  healthy: { color: '#22C55E', label: 'Healthy connection' },
  slow: { color: '#F59E0B', label: 'Slow connection' },
  reconnecting: { color: '#EF4444', label: 'Connection lost — reconnecting' },
};

function ConnectionDot({ health }: { health: ConnectionHealth }) {
  const meta = CONNECTION_META[health];
  return (
    <Box
      as="span"
      display="inline-block"
      w="11px"
      h="11px"
      borderRadius="full"
      flexShrink={0}
      style={{
        backgroundColor: meta.color,
        boxShadow: `0 0 0 3px ${meta.color}33`,
        animation: health === 'reconnecting' ? 'ggConnPulse 1.2s ease-in-out infinite' : undefined,
      }}
      role="status"
      aria-label={meta.label}
      title={meta.label}
      data-testid="connection-dot"
      data-health={health}
    />
  );
}

const PULSE_KEYFRAMES = `
@keyframes ggConnPulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.85); }
}
`;

export function PlayerList({
  players,
  selfSessionId,
  isLeader,
  onKick,
  onTransferLeader,
}: PlayerListProps) {
  const emptySlots = Math.max(0, MAX_PLAYERS - players.length);
  return (
    <SectionCard
      as="section"
      title="Players"
      p={{ base: '3.5', md: '4' }}
      headerRight={
        <Flex align="center" gap="3" wrap="wrap" justify="flex-end">
          <Flex align="center" gap="2.5" fontSize="11px" fontWeight="600" color="text.muted" display={{ base: 'none', sm: 'flex' }}>
            <Flex align="center" gap="1">
              <Box w="8px" h="8px" borderRadius="full" bg="#22C55E" />
              Good
            </Flex>
            <Flex align="center" gap="1">
              <Box w="8px" h="8px" borderRadius="full" bg="#F59E0B" />
              Slow
            </Flex>
            <Flex align="center" gap="1">
              <Box w="8px" h="8px" borderRadius="full" bg="#EF4444" />
              Reconnecting
            </Flex>
          </Flex>
          <Text color="text.muted" fontSize="md" fontWeight="700">
            {players.length}/{MAX_PLAYERS}
          </Text>
        </Flex>
      }
      aria-label="Players"
    >
      <style>{PULSE_KEYFRAMES}</style>
      <SimpleGrid as="ul" columns={{ base: 1, sm: 2 }} gap="2.5" p="0" m="0">
        {players.map((player) => {
          const character = isCharacterId(player.characterId) ? CHARACTER_REGISTRY[player.characterId] : null;
          const isSelf = player.sessionId === selfSessionId;
          const canKick = isLeader && player.sessionId !== selfSessionId;
          const canTransferLeader = Boolean(onTransferLeader) && canKick && player.connected;
          const health: ConnectionHealth = !player.connected
            ? 'reconnecting'
            : (player.connectionHealth ?? 'healthy');
          return (
            <li key={player.sessionId} style={{ listStyle: 'none' }}>
              <PlayerBadgeRow
                name={player.name}
                characterId={player.characterId}
                isSelf={isSelf}
                dimmed={!player.connected}
                avatarSize={42}
                subtitle={character ? character.displayName : 'Choosing a character…'}
                badges={
                  <>
                    <ConnectionDot health={health} />
                    {player.isLeader ? (
                      <Badge colorPalette="gold" variant="solid" borderRadius="full" aria-label="Party leader" gap="1" fontSize="10px">
                        <GameIcon name="crown" size={12} />
                        Leader
                      </Badge>
                    ) : null}
                  </>
                }
                rightSlot={
                  <Flex align="center" gap="1">
                    <GameIcon
                      name={player.isReady ? 'ready' : 'waiting'}
                      size={24}
                      title={player.isReady ? 'Ready' : 'Not ready'}
                    />
                    {canTransferLeader ? (
                      <IconButton
                        aria-label={`Make ${player.name} leader`}
                        title={`Make ${player.name} leader`}
                        size="sm"
                        variant="ghost"
                        colorPalette="gold"
                        borderRadius="full"
                        onClick={() => onTransferLeader?.(player.sessionId)}
                      >
                        <GameIcon name="crown" size={16} />
                      </IconButton>
                    ) : null}
                    {canKick ? (
                      <IconButton
                        aria-label={`Kick ${player.name}`}
                        title={`Kick ${player.name}`}
                        size="sm"
                        variant="ghost"
                        colorPalette="cranberry"
                        borderRadius="full"
                        onClick={() => onKick(player.sessionId)}
                      >
                        <GameIcon name="close" size={16} />
                      </IconButton>
                    ) : null}
                  </Flex>
                }
              />
            </li>
          );
        })}
        {Array.from({ length: emptySlots }, (_, index) => (
          <Flex
            as="li"
            key={`empty-${index}`}
            listStyleType="none"
            align="center"
            justify="center"
            minH="52px"
            borderRadius="2xl"
            borderWidth="2px"
            borderStyle="dashed"
            borderColor="snow.400"
            color="snow.600"
            fontSize="sm"
          >
            Waiting for a friend…
          </Flex>
        ))}
      </SimpleGrid>
    </SectionCard>
  );
}
