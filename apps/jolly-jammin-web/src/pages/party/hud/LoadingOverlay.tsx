import { Flex, Heading, Spinner, Text, VStack } from '@chakra-ui/react';
import { MINIGAME_REGISTRY, isMinigameId } from '@average.dev/jolly-jammin-shared';
import { resolveActiveSeason } from '../../../season/season';
import { useSettings } from '../../../settings/settingsStore';
import type { PartySnapshot } from '../../../state/partyStore';
import { GameIcon } from '../../../ui/GameIcon';
import { PartyPageShell } from '../../../ui/LobbyPrimitives';

/** Opaque overlay shown while assets for the next minigame load. */
export function LoadingOverlay({ snapshot }: { snapshot: PartySnapshot }) {
  const settings = useSettings();
  const season = resolveActiveSeason(settings.seasonPreview);
  const game = isMinigameId(snapshot.currentMinigameId) ? MINIGAME_REGISTRY[snapshot.currentMinigameId] : null;
  const loaded = snapshot.players.filter((p) => p.assetsLoaded).length;
  return (
    <PartyPageShell season={season} particleCount={22}>
      <Flex
        position="absolute"
        inset="0"
        zIndex={7}
        align="center"
        justify="center"
        p="6"
        role="status"
        aria-label="Loading the next game"
      >
        <VStack gap="4" textAlign="center" maxW="lg">
          {snapshot.modeKind === 'tournament' ? (
            <Flex align="center" gap="1.5" fontWeight="700" color="cranberry.600" fontSize="lg">
              <GameIcon name="trophy" size={22} />
              Round {snapshot.roundIndex + 1} of {Math.max(snapshot.roundCount, 1)}
            </Flex>
          ) : null}
          <GameIcon name={game?.iconKey ?? 'gift'} size={84} />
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
      </Flex>
    </PartyPageShell>
  );
}
