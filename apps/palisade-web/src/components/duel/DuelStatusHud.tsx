import { memo } from 'react';
import { Badge, Box, HStack, Stack, Text } from '@chakra-ui/react';
import { Clock, Crown, Trophy } from 'lucide-react';
import type { PlayerBoxSnapshot } from '@average.dev/palisade-shared';
import type { DuelHudSnapshot } from '../../network/RoomBridge';
import { Button, SwordGladiusIcon } from '../ui';

export interface DuelStatusHudProps {
  duel: DuelHudSnapshot;
  players: readonly PlayerBoxSnapshot[];
  isSpectating?: boolean;
  scoreboardInputMode?: 'hold' | 'toggle';
  onOpenScoreboard: () => void;
}

export function formatMatchClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Top-center compact King of the Hill Duel HUD showing King vs Challenger,
 * bout timer / match clock, next queued challenger, and Scoreboard trigger.
 */
export const DuelStatusHud = memo(function DuelStatusHud({
  duel,
  players,
  isSpectating = false,
  scoreboardInputMode = 'hold',
  onOpenScoreboard,
}: DuelStatusHudProps) {
  const byId = new Map<string, PlayerBoxSnapshot>();
  for (const p of players) {
    byId.set(p.sessionId, p);
  }

  const king = byId.get(duel.kingSessionId);
  const challenger = byId.get(duel.challengerSessionId);
  const nextId = duel.queueOrder[0];
  const nextPlayer = nextId ? byId.get(nextId) : undefined;
  const kingHpPct =
    king && king.maxHp > 0 ? Math.max(0, Math.min(100, (king.hp / king.maxHp) * 100)) : 0;
  const challengerHpPct =
    challenger && challenger.maxHp > 0
      ? Math.max(0, Math.min(100, (challenger.hp / challenger.maxHp) * 100))
      : 0;

  let centerStatus = formatMatchClock(duel.matchElapsedSeconds);
  if (duel.duelPhase === 'countdown') {
    centerStatus = `Starting in ${Math.max(0, duel.phaseTimerSeconds)}s`;
  } else if (duel.duelPhase === 'fighting') {
    centerStatus = `${Math.max(0, duel.phaseTimerSeconds)}s`;
  } else if (duel.duelPhase === 'bout_end') {
    centerStatus = `Next bout ${Math.max(0, duel.phaseTimerSeconds)}s`;
  } else if (duel.duelPhase === 'waiting_for_challenger') {
    centerStatus = 'Free-Roam';
  }

  return (
    <Stack
      role="status"
      aria-live="polite"
      pointerEvents="auto"
      gap={1.5}
      px={3.5}
      py={2}
      minW="270px"
      maxW="min(94vw, 440px)"
      borderRadius="lg"
      bg="var(--palisade-hud-bg)"
      borderWidth="1.5px"
      borderColor={
        duel.duelPhase === 'fighting'
          ? 'rgba(214, 69, 65, 0.72)'
          : 'var(--palisade-panel-border-strong)'
      }
      boxShadow="0 8px 24px rgba(0, 0, 0, 0.42)"
      backdropFilter="blur(10px)"
    >
      {/* Top row: Bout / Clock / Scoreboard */}
      <HStack justify="space-between" gap={2}>
        <HStack gap={1.5}>
          <Badge
            bg="rgba(217, 147, 38, 0.22)"
            color="var(--palisade-heading-accent)"
            px={2}
            py={0.5}
            borderRadius="full"
            fontSize="2xs"
            fontWeight="800"
          >
            {duel.boutNumber > 0 ? `Bout #${duel.boutNumber}` : 'Duel Arena'}
          </Badge>
          <HStack gap={1} color="var(--palisade-text-muted)" fontSize="2xs" fontWeight="700">
            <Clock size={11} aria-hidden="true" />
            <Text fontVariantNumeric="tabular-nums">
              {formatMatchClock(duel.matchElapsedSeconds)}
            </Text>
          </HStack>
        </HStack>

        <HStack gap={1.5}>
          {isSpectating && (
            <Badge
              bg="rgba(59, 130, 246, 0.2)"
              color="#93c5fd"
              px={2}
              py={0.5}
              borderRadius="full"
              fontSize="2xs"
              fontWeight="700"
            >
              Spectating
            </Badge>
          )}
          <Button
            type="button"
            variant="stone"
            size="xs"
            minH="26px"
            px={2.5}
            title={
              scoreboardInputMode === 'hold'
                ? 'Hold Tab or click to open scoreboard'
                : 'Press Tab or click to toggle scoreboard'
            }
            onClick={onOpenScoreboard}
          >
            <Trophy size={12} aria-hidden="true" />
            {scoreboardInputMode === 'hold' ? 'Scoreboard [Hold Tab]' : 'Scoreboard [Tab]'}
          </Button>
        </HStack>
      </HStack>

      {/* Matchup row */}
      <HStack justify="space-between" align="center" gap={2}>
        {/* King */}
        <Stack gap={0.5} flex="1" minW={0}>
          <HStack gap={1} color="#e5a93c" minW={0}>
            <Crown size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
            <Text
              fontSize="xs"
              fontWeight="800"
              color="var(--palisade-text)"
              truncate
            >
              {king?.name ?? 'TBD'}
            </Text>
          </HStack>
          <Box
            h="5px"
            w="full"
            borderRadius="full"
            bg="var(--palisade-panel-recessed)"
            overflow="hidden"
          >
            <Box
              h="full"
              w={`${kingHpPct}%`}
              bg="#d99326"
              transition="width 150ms ease"
            />
          </Box>
        </Stack>

        {/* Center VS / Timer */}
        <Stack align="center" gap={0} flexShrink={0} px={1.5}>
          <Text
            fontSize="2xs"
            fontWeight="900"
            letterSpacing="0.08em"
            textTransform="uppercase"
            color={duel.duelPhase === 'fighting' ? '#ef4444' : 'var(--palisade-heading-accent)'}
            fontVariantNumeric="tabular-nums"
          >
            {centerStatus}
          </Text>
          <SwordGladiusIcon size={13} />
        </Stack>

        {/* Challenger */}
        <Stack gap={0.5} flex="1" minW={0} align="flex-end">
          <Text
            fontSize="xs"
            fontWeight="800"
            color={challenger ? 'var(--palisade-text)' : 'var(--palisade-text-muted)'}
            truncate
            maxW="full"
          >
            {challenger?.name ?? 'Awaiting Challenger'}
          </Text>
          <Box
            h="5px"
            w="full"
            borderRadius="full"
            bg="var(--palisade-panel-recessed)"
            overflow="hidden"
          >
            <Box
              h="full"
              ml="auto"
              w={`${challenger ? challengerHpPct : 0}%`}
              bg="#d64541"
              transition="width 150ms ease"
            />
          </Box>
        </Stack>
      </HStack>

      {nextPlayer && (
        <Text fontSize="2xs" color="var(--palisade-text-muted)" textAlign="center" truncate>
          Up Next: <strong style={{ color: 'var(--palisade-text)' }}>{nextPlayer.name}</strong>
          {duel.queueOrder.length > 1 ? ` (+${duel.queueOrder.length - 1} more)` : ''}
        </Text>
      )}
    </Stack>
  );
});
