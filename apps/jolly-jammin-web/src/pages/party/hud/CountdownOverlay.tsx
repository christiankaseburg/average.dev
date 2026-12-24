import { Box, Text } from '@chakra-ui/react';
import { MINIGAME_REGISTRY, isMinigameId } from '@average.dev/jolly-jammin-shared';
import { AnimatePresence, motion } from 'framer-motion';
import type { PartySnapshot } from '../../../state/partyStore';
import { GameIcon } from '../../../ui/GameIcon';

export type CountdownLabel = { kind: 'number'; value: number } | { kind: 'go' } | null;

export function getCountdownLabel(
  snapshot: Pick<PartySnapshot, 'phase' | 'phaseSeconds' | 'roundSeconds'>,
): CountdownLabel {
  if (snapshot.phase === 'countdown' && snapshot.phaseSeconds > 0) {
    return { kind: 'number', value: snapshot.phaseSeconds };
  }
  if (snapshot.phase === 'playing' && snapshot.roundSeconds < 1) return { kind: 'go' };
  return null;
}

/** Big 3-2-1-GO text with the minigame hint underneath. */
export function CountdownOverlay({ snapshot }: { snapshot: PartySnapshot }) {
  const label = getCountdownLabel(snapshot);
  const text = label?.kind === 'number' ? String(label.value) : label?.kind === 'go' ? 'GO!' : null;
  const game = isMinigameId(snapshot.currentMinigameId) ? MINIGAME_REGISTRY[snapshot.currentMinigameId] : null;

  return (
    <Box
      position="absolute"
      inset="0"
      pointerEvents="none"
      zIndex={6}
      display="grid"
      placeItems="center"
      aria-live="assertive"
    >
      <AnimatePresence mode="popLayout">
        {text ? (
          <motion.div
            key={text}
            initial={{ scale: 0.3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 18, duration: 0.35 }}
          >
            <Text
              fontSize={{ base: '8xl', md: '9xl' }}
              fontWeight="700"
              lineHeight="1"
              color={label?.kind === 'go' ? 'gold.400' : 'white'}
              textShadow="0 6px 0 #D7263D, 0 14px 30px rgba(0,0,0,0.4)"
              style={{ WebkitTextStroke: '4px #931427', paintOrder: 'stroke fill' }}
            >
              {text}
            </Text>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {snapshot.phase === 'countdown' && game ? (
        <Text
          position="absolute"
          bottom={{ base: '12', md: '16' }}
          mx="4"
          px="5"
          py="2"
          textAlign="center"
          bg="rgba(255,255,255,0.92)"
          borderRadius="full"
          color="pine.900"
          fontWeight="600"
          fontSize={{ base: 'md', md: 'xl' }}
        >
          <GameIcon name={game.iconKey} size={22} /> {game.howToPlay}
        </Text>
      ) : null}
    </Box>
  );
}
