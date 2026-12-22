import { Box, Heading, Spinner, Text, VStack } from '@chakra-ui/react';
import { MINIGAME_REGISTRY, isMinigameId } from '@average.dev/christmas-party-shared';
import type { PartySnapshot } from '../../../state/partyStore';
import { SnowBackdrop } from '../../../ui/SnowBackdrop';

/** Opaque overlay shown while assets for the next minigame load. */
export function LoadingOverlay({ snapshot }: { snapshot: PartySnapshot }) {
  const game = isMinigameId(snapshot.currentMinigameId) ? MINIGAME_REGISTRY[snapshot.currentMinigameId] : null;
  const loaded = snapshot.players.filter((p) => p.assetsLoaded).length;
  return (
    <Box
      position="absolute"
      inset="0"
      zIndex={7}
      display="grid"
      placeItems="center"
      p="6"
      bgGradient="to-b"
      gradientFrom="ice.200"
      gradientTo="snow.50"
      role="status"
      aria-label="Loading the next game"
    >
      <SnowBackdrop count={22} />
      <VStack position="relative" zIndex={1} gap="4" textAlign="center" maxW="lg">
        {snapshot.modeKind === 'tournament' ? (
          <Text fontWeight="700" color="cranberry.600" fontSize="lg">
            🏆 Round {snapshot.roundIndex + 1} of {Math.max(snapshot.roundCount, 1)}
          </Text>
        ) : null}
        <Text fontSize="7xl" lineHeight="1" aria-hidden="true">
          {game?.icon ?? '🎁'}
        </Text>
        <Heading size="4xl" color="cranberry.600">
          {game?.name ?? 'Get ready!'}
        </Heading>
        {game ? (
          <Text fontSize="xl" color="pine.800">
            {game.howToPlay}
          </Text>
        ) : null}
        <Spinner size="lg" color="pine.500" borderWidth="4px" />
        <Text color="text.muted">
          Loading… {loaded}/{snapshot.players.length} ready
        </Text>
      </VStack>
    </Box>
  );
}
