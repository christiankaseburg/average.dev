import { Box, Flex, Progress, Text } from '@chakra-ui/react';
import { CHARACTER_REGISTRY, isCharacterId } from '@average.dev/jolly-jammin-shared';
import type { PlayerView } from '../../../state/partyStore';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { GameIcon } from '../../../ui/GameIcon';
import { HudLayout } from './HudLayout';
import { StatPill } from './StatPill';
import { formatTime } from './hudUtils';
import type { HudProps } from './types';

export function sortByProgress(players: readonly PlayerView[]): PlayerView[] {
  return [...players].sort((a, b) => b.progress - a.progress || a.joinOrder - b.joinOrder);
}

function ProgressRow({ player, isSelf }: { player: PlayerView; isSelf: boolean }) {
  const percent = Math.round(Math.min(1, Math.max(0, player.progress)) * 100);
  const accent = isCharacterId(player.characterId) ? CHARACTER_REGISTRY[player.characterId].accent : '#A9BDCF';
  return (
    <Flex align="center" gap="2" data-testid="progress-row">
      <CharacterAvatar characterId={player.characterId} size={26} />
      <Box flex="1" minW="0">
        <Text fontSize="xs" fontWeight={isSelf ? '700' : '500'} color="pine.900" truncate>
          {player.name}
        </Text>
        <Progress.Root value={percent} size="sm" aria-label={`${player.name} progress`}>
          <Progress.Track borderRadius="full" bg="snow.300">
            <Progress.Range style={{ background: accent }} />
          </Progress.Track>
        </Progress.Root>
      </Box>
    </Flex>
  );
}

export function CandyCaneDashHud({ snapshot, tournamentCard }: HudProps) {
  const sorted = sortByProgress(snapshot.players);
  return (
    <HudLayout
      topLeft={
        <>
          {tournamentCard}
          <Box
            w={{ base: '124px', md: '210px' }}
            bg="rgba(255,255,255,0.9)"
            borderRadius="2xl"
            boxShadow="card"
            p={{ base: '2', md: '2.5' }}
            data-testid="candy-scoreboard"
          >
            <Flex direction="column" gap="1.5">
              {sorted.map((player) => (
                <ProgressRow
                  key={player.sessionId}
                  player={player}
                  isSelf={player.sessionId === snapshot.selfSessionId}
                />
              ))}
            </Flex>
          </Box>
        </>
      }
      topCenter={
        <StatPill label="Elapsed time">
          <GameIcon name="timer" size={16} /> {formatTime(snapshot.roundSeconds)}
        </StatPill>
      }
    />
  );
}
