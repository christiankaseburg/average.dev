import { memo } from 'react';
import { Badge, Box, HStack, Stack, Text } from '@chakra-ui/react';
import { Zap } from 'lucide-react';
import type { WavePhase } from '@average.dev/palisade-shared';
import { Button, SwordGladiusIcon, TowerShieldIcon } from '../ui';

export interface WaveStatusHudProps {
  waveNumber: number;
  wavePhase: WavePhase;
  waveTimerSeconds: number;
  enemiesRemaining: number;
  baseHp: number;
  baseMaxHp: number;
  isLeader: boolean;
  onStartWaveEarly: () => void;
}

function getKeepBarColor(ratio: number): string {
  if (ratio > 0.6) {
    return '#2f855a';
  }
  if (ratio > 0.3) {
    return '#d99326';
  }
  return '#d64541';
}

/**
 * Top-center compact Survivor Wave Defense HUD showing Medieval Keep HP,
 * current wave phase/countdown timer, remaining enemies, and leader Quick Start Wave button.
 */
export const WaveStatusHud = memo(function WaveStatusHud({
  waveNumber,
  wavePhase,
  waveTimerSeconds,
  enemiesRemaining,
  baseHp,
  baseMaxHp,
  isLeader,
  onStartWaveEarly,
}: WaveStatusHudProps) {
  const safeMax = Math.max(1, baseMaxHp);
  const ratio = Math.max(0, Math.min(1, baseHp / safeMax));
  const secondsDisplay = Math.max(0, Math.ceil(waveTimerSeconds));
  const showQuickStart = wavePhase === 'prep' || wavePhase === 'intermission';

  let statusLabel = 'Preparing defense...';
  if (wavePhase === 'prep') {
    statusLabel = `Wave ${Math.max(1, waveNumber)} in ${secondsDisplay}s`;
  } else if (wavePhase === 'intermission') {
    statusLabel = `Next wave in ${secondsDisplay}s`;
  } else if (wavePhase === 'active') {
    statusLabel = `${enemiesRemaining} ${enemiesRemaining === 1 ? 'enemy' : 'enemies'} left`;
  } else if (wavePhase === 'victory') {
    statusLabel = 'Victory!';
  } else if (wavePhase === 'defeat') {
    statusLabel = 'Keep Fallen';
  }

  return (
    <Stack
      role="status"
      aria-live="polite"
      pointerEvents="auto"
      gap={1.5}
      px={3.5}
      py={2}
      minW="220px"
      maxW="min(92vw, 330px)"
      borderRadius="lg"
      bg="var(--palisade-hud-bg)"
      borderWidth="1.5px"
      borderColor={
        wavePhase === 'active'
          ? 'rgba(214, 69, 65, 0.7)'
          : 'var(--palisade-panel-border-strong)'
      }
      boxShadow="0 8px 24px rgba(0, 0, 0, 0.4)"
      backdropFilter="blur(10px)"
    >
      <HStack justify="space-between" gap={2}>
        <HStack gap={1.5} color={wavePhase === 'active' ? '#d64541' : 'var(--palisade-heading-accent)'}>
          {wavePhase === 'active' ? (
            <SwordGladiusIcon size={15} />
          ) : (
            <TowerShieldIcon size={15} />
          )}
          <Badge
            bg={
              wavePhase === 'active'
                ? 'rgba(214, 69, 65, 0.22)'
                : 'rgba(217, 147, 38, 0.22)'
            }
            color={wavePhase === 'active' ? '#c53030' : 'var(--palisade-heading-accent)'}
            px={2}
            py={0.5}
            borderRadius="full"
            fontSize="2xs"
            fontWeight="700"
          >
            Wave {Math.max(1, waveNumber)}
          </Badge>
        </HStack>
        <Text fontSize="xs" fontWeight="700" color="var(--palisade-text)">
          {statusLabel}
        </Text>
      </HStack>

      <Stack gap={0.5}>
        <HStack justify="space-between">
          <Text fontSize="2xs" color="var(--palisade-text-muted)" fontWeight="600">
            Keep HP
          </Text>
          <Text
            fontSize="2xs"
            color="var(--palisade-text)"
            fontWeight="700"
            fontVariantNumeric="tabular-nums"
          >
            {Math.round(baseHp)} / {Math.round(safeMax)}
          </Text>
        </HStack>
        <Box
          w="full"
          h="7px"
          borderRadius="full"
          bg="var(--palisade-panel-recessed)"
          borderWidth="1px"
          borderColor="var(--palisade-panel-border)"
          overflow="hidden"
        >
          <Box
            h="full"
            w={`${ratio * 100}%`}
            bg={getKeepBarColor(ratio)}
            transition="width 180ms ease, background-color 180ms ease"
          />
        </Box>
      </Stack>

      {showQuickStart &&
        (isLeader ? (
          <Button
            type="button"
            size="xs"
            minH="32px"
            variant="gold"
            onClick={onStartWaveEarly}
          >
            <Zap size={13} aria-hidden="true" />
            Start Wave Now
          </Button>
        ) : (
          <Text fontSize="2xs" color="var(--palisade-text-muted)" textAlign="center">
            Party leader can start wave early
          </Text>
        ))}
    </Stack>
  );
});
