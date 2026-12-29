import { Box, Button, Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { Crown, RotateCcw, Skull } from 'lucide-react';
import type { WavePhase } from '@average.dev/palisade-shared';

export interface MatchOutcomeOverlayProps {
  wavePhase: WavePhase;
  waveNumber: number;
  baseHp: number;
  canResetRound: boolean;
  onResetRound: () => void;
  onBackToLobby: () => void;
}

/**
 * Victory / Defeat modal overlay for Survivor Wave Defense matches.
 */
export function MatchOutcomeOverlay({
  wavePhase,
  waveNumber,
  baseHp,
  canResetRound,
  onResetRound,
  onBackToLobby,
}: MatchOutcomeOverlayProps) {
  if (wavePhase !== 'victory' && wavePhase !== 'defeat') {
    return null;
  }

  const isVictory = wavePhase === 'victory';

  return (
    <Box
      role="dialog"
      aria-label={isVictory ? 'Victory' : 'Defeat'}
      position="fixed"
      inset={0}
      zIndex={45}
      display="flex"
      alignItems="center"
      justifyContent="center"
      bg="rgba(10, 11, 14, 0.72)"
      backdropFilter="blur(6px)"
      p={4}
    >
      <Stack
        maxW="md"
        w="full"
        gap={4}
        p={6}
        borderRadius="2xl"
        bg="rgba(24, 25, 29, 0.96)"
        borderWidth="1px"
        borderColor={isVictory ? 'banner.400' : '#e53e3e'}
        textAlign="center"
        align="center"
      >
        <Box color={isVictory ? 'banner.400' : '#f87171'}>
          {isVictory ? <Crown size={40} aria-hidden="true" /> : <Skull size={40} aria-hidden="true" />}
        </Box>
        <Heading as="h2" size="xl" color={isVictory ? 'banner.400' : 'stone.50'}>
          {isVictory ? 'Victory!' : 'The Keep Has Fallen'}
        </Heading>
        <Text fontSize="sm" color="stone.200">
          {isVictory
            ? `You defended the Medieval Keep through Wave ${waveNumber} with ${Math.round(baseHp)} HP remaining.`
            : `Your defenses held until Wave ${waveNumber}. Rebuild and try again!`}
        </Text>
        <HStack gap={3} flexWrap="wrap" justify="center" pt={1}>
          {canResetRound && (
            <Button bg="meadow.500" color="white" onClick={onResetRound}>
              <RotateCcw size={15} aria-hidden="true" />
              Play Again
            </Button>
          )}
          <Button
            variant="outline"
            borderColor="whiteAlpha.300"
            color="stone.100"
            onClick={onBackToLobby}
          >
            Back to Lobby
          </Button>
        </HStack>
      </Stack>
    </Box>
  );
}
