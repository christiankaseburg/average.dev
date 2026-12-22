import { Box, Flex, Text } from '@chakra-ui/react';
import type { PlayerView } from '../../../state/partyStore';
import { computeStandings } from '../results/standings';
import type { HudProps } from './types';

export function formatRoundLabel(roundIndex: number, roundCount: number): string {
  return `Round ${roundIndex + 1}/${Math.max(roundCount, 1)}`;
}

function ScoreLine({ player, score, isSelf }: { player: PlayerView | null; score: number; isSelf: boolean }) {
  return (
    <Flex justify="space-between" gap="3" fontSize="sm" fontWeight={isSelf ? '700' : '500'}>
      <Text truncate maxW="100px">
        {player?.name ?? 'Player'}
      </Text>
      <Text>{score}</Text>
    </Flex>
  );
}

/** Compact corner card: tournament round + running scores. */
export function RoundInfoCard({ snapshot }: HudProps) {
  if (snapshot.modeKind !== 'tournament') return null;
  const standings = computeStandings(snapshot.players, snapshot.scores);
  return (
    <Box
      position="absolute"
      top="3"
      left="3"
      minW="130px"
      bg="rgba(255,255,255,0.9)"
      borderRadius="2xl"
      boxShadow="card"
      px="3"
      py="2"
      color="pine.900"
    >
      <Text fontWeight="700" color="cranberry.600">
        🏆 {formatRoundLabel(snapshot.roundIndex, snapshot.roundCount)}
      </Text>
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
