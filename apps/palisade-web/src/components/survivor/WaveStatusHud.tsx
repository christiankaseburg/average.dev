import { Badge, Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import { Shield, Swords, Zap } from 'lucide-react';
import type { WavePhase } from '@average.dev/palisade-shared';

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
    return '#22c55e';
  }
  if (ratio > 0.3) {
    return '#f59e0b';
  }
  return '#ef4444';
}

/**
 * Top-center compact Survivor Wave Defense HUD showing Medieval Keep HP,
 * current wave phase/countdown timer, remaining enemies, and leader Quick Start Wave button.
 */
export function WaveStatusHud({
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
      minW="230px"
      maxW="min(92vw, 340px)"
      borderRadius="xl"
      bg="rgba(18, 19, 21, 0.9)"
      borderWidth="1px"
      borderColor={wavePhase === 'active' ? 'rgba(239, 68, 68, 0.55)' : 'rgba(214, 158, 46, 0.45)'}
      boxShadow="0 10px 28px rgba(0, 0, 0, 0.45)"
      backdropFilter="blur(10px)"
    >
      <HStack justify="space-between" gap={2}>
        <HStack gap={1.5}>
          {wavePhase === 'active' ? (
            <Swords size={14} color="#f87171" aria-hidden="true" />
          ) : (
            <Shield size={14} color="#d69e2e" aria-hidden="true" />
          )}
          <Badge
            bg={wavePhase === 'active' ? 'rgba(220, 38, 38, 0.25)' : 'rgba(214, 158, 46, 0.22)'}
            color={wavePhase === 'active' ? '#fca5a5' : 'banner.400'}
            px={2}
            py={0.5}
            borderRadius="full"
            fontSize="2xs"
          >
            Wave {Math.max(1, waveNumber)}
          </Badge>
        </HStack>
        <Text fontSize="xs" fontWeight="700" color="stone.50">
          {statusLabel}
        </Text>
      </HStack>

      <Stack gap={0.5}>
        <HStack justify="space-between">
          <Text fontSize="2xs" color="stone.300" fontWeight="600">
            Keep HP
          </Text>
          <Text fontSize="2xs" color="stone.100" fontWeight="700">
            {Math.round(baseHp)} / {Math.round(safeMax)}
          </Text>
        </HStack>
        <Box w="full" h="7px" borderRadius="full" bg="whiteAlpha.200" overflow="hidden">
          <Box
            h="full"
            w={`${ratio * 100}%`}
            bg={getKeepBarColor(ratio)}
            transition="width 180ms ease, background-color 180ms ease"
          />
        </Box>
      </Stack>

      {showQuickStart && (
        isLeader ? (
          <Button
            type="button"
            size="xs"
            bg="banner.500"
            color="stone.900"
            fontWeight="700"
            _hover={{ bg: 'banner.400' }}
            onClick={onStartWaveEarly}
          >
            <Zap size={13} aria-hidden="true" />
            Start Wave Now
          </Button>
        ) : (
          <Text fontSize="2xs" color="stone.400" textAlign="center">
            Party leader can start wave early
          </Text>
        )
      )}
    </Stack>
  );
}
