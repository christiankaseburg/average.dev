import { memo } from 'react';
import { Badge, Box, Stack, Text } from '@chakra-ui/react';
import { Crown } from 'lucide-react';
import type { DuelWinReason, PlayerBoxSnapshot } from '@average.dev/palisade-shared';
import type { DuelHudSnapshot } from '../../network/RoomBridge';

export interface DuelBoutBannerProps {
  duel: DuelHudSnapshot;
  players: readonly PlayerBoxSnapshot[];
}

const REASON_LABELS: Record<Exclude<DuelWinReason, ''>, string> = {
  ko: 'KNOCKOUT',
  ring_out: 'RING OUT',
  timeout: 'TIME DECISION',
  forfeit: 'FORFEIT',
};

/**
 * Center-screen transient duel phase banner for pre-bout countdowns (3-2-1)
 * and bout-end winner celebrations.
 */
export const DuelBoutBanner = memo(function DuelBoutBanner({
  duel,
  players,
}: DuelBoutBannerProps) {
  if (duel.duelPhase !== 'countdown' && duel.duelPhase !== 'bout_end') {
    return null;
  }

  const findName = (id: string): string =>
    players.find((p) => p.sessionId === id)?.name ??
    duel.stats.find((s) => s.sessionId === id)?.name ??
    'Champion';

  if (duel.duelPhase === 'countdown') {
    return (
      <Box
        pointerEvents="none"
        position="fixed"
        top="28%"
        left="50%"
        transform="translate(-50%, -50%)"
        zIndex={40}
        role="status"
        aria-live="assertive"
      >
        <Stack align="center" gap={1}>
          <Badge
            bg="rgba(24, 20, 15, 0.85)"
            borderWidth="1px"
            borderColor="rgba(229, 169, 60, 0.65)"
            color="#e5a93c"
            px={3}
            py={1}
            borderRadius="full"
            fontFamily="heading"
            fontSize="xs"
            fontWeight="800"
            letterSpacing="0.16em"
            textTransform="uppercase"
          >
            Bout #{duel.boutNumber}
          </Badge>
          <Text
            fontFamily="heading"
            fontSize={{ base: '5xl', md: '7xl' }}
            fontWeight="900"
            color="#f8e8c8"
            lineHeight="1"
            textShadow="0 6px 24px rgba(0, 0, 0, 0.85), 0 0 18px rgba(229, 169, 60, 0.55)"
          >
            {duel.phaseTimerSeconds > 0 ? duel.phaseTimerSeconds : 'FIGHT!'}
          </Text>
          <Text
            fontSize="sm"
            fontWeight="700"
            color="#f1e6d2"
            textShadow="0 2px 10px rgba(0, 0, 0, 0.9)"
          >
            {findName(duel.kingSessionId)} vs {findName(duel.challengerSessionId)}
          </Text>
        </Stack>
      </Box>
    );
  }

  const winnerName = findName(duel.lastWinnerSessionId);
  const reasonLabel = duel.lastWinReason ? REASON_LABELS[duel.lastWinReason] : 'VICTORY';

  return (
    <Box
      pointerEvents="none"
      position="fixed"
      top="30%"
      left="50%"
      transform="translate(-50%, -50%)"
      zIndex={40}
      role="status"
      aria-live="assertive"
    >
      <Stack
        align="center"
        gap={1.5}
        px={6}
        py={4}
        borderRadius="xl"
        bg="rgba(22, 17, 13, 0.88)"
        borderWidth="2px"
        borderColor="#e5a93c"
        boxShadow="0 16px 40px rgba(0, 0, 0, 0.65)"
      >
        <Badge
          bg="rgba(214, 69, 65, 0.28)"
          color="#fca5a5"
          px={3}
          py={0.5}
          borderRadius="full"
          fontSize="xs"
          fontWeight="900"
          letterSpacing="0.14em"
        >
          {reasonLabel}
        </Badge>
        <Box color="#e5a93c">
          <Crown size={28} aria-hidden="true" />
        </Box>
        <Text
          fontFamily="heading"
          fontSize={{ base: 'xl', md: '2xl' }}
          fontWeight="900"
          color="#f8e8c8"
          textAlign="center"
        >
          {winnerName} Holds the Crown!
        </Text>
        <Text fontSize="xs" color="#d4c4a8">
          Next bout in {Math.max(0, duel.phaseTimerSeconds)}s
        </Text>
      </Stack>
    </Box>
  );
});
