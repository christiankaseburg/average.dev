import { Box, Flex, Text } from '@chakra-ui/react';
import type { PlayerView } from '../../../state/partyStore';
import { GameIcon } from '../../../ui/GameIcon';
import { computeStandings } from '../results/standings';
import type { HudProps } from './types';

export function formatRoundLabel(roundIndex: number, roundCount: number): string {
  return `Round ${roundIndex + 1}/${Math.max(roundCount, 1)}`;
}

export interface RoundInfoCardProps extends HudProps {
  /** Render in normal flow inside a parent `HudLayout` top-left stack instead of `position: absolute`. */
  inline?: boolean;
}

function ScoreLine({ player, score, isSelf }: { player: PlayerView | null; score: number; isSelf: boolean }) {
  return (
    <Flex justify="space-between" gap="2" fontSize={{ base: 'xs', md: 'sm' }} fontWeight={isSelf ? '700' : '500'}>
      <Text truncate maxW={{ base: '78px', md: '125px' }}>
        {player?.name ?? 'Player'}
      </Text>
      <Text>{score}</Text>
    </Flex>
  );
}

/** Compact corner card: tournament round + running scores. */
export function RoundInfoCard({ snapshot, inline = false }: RoundInfoCardProps) {
  if (snapshot.modeKind !== 'tournament') return null;
  const standings = computeStandings(snapshot.players, snapshot.scores);
  return (
    <Box
      position={inline ? undefined : 'absolute'}
      top={inline ? undefined : '3'}
      left={inline ? undefined : '3'}
      w={{ base: '124px', md: '190px' }}
      bg="rgba(255,255,255,0.9)"
      borderRadius="2xl"
      boxShadow="card"
      px={{ base: '2', md: '3' }}
      py={{ base: '1.5', md: '2' }}
      color="pine.900"
      data-testid="round-info-card"
    >
      <Flex align="center" gap="1.5" fontWeight="700" fontSize={{ base: 'xs', md: 'sm' }} color="cranberry.600">
        <GameIcon name="trophy" size={16} />
        {formatRoundLabel(snapshot.roundIndex, snapshot.roundCount)}
      </Flex>
      {standings.map((standing) => (
        <ScoreLine
          key={standing.sessionId}
          player={standing.player}
          score={standing.score}
          isSelf={standing.sessionId === snapshot.selfSessionId}
        />
      ))}
    </Box>
  );
}
