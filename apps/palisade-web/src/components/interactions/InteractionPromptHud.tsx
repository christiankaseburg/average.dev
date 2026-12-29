import { memo } from 'react';
import { Badge, Button, HStack, Text } from '@chakra-ui/react';
import type { InteractableCandidate } from '@average.dev/palisade-shared';

export interface InteractionPromptHudProps {
  candidate: InteractableCandidate | null;
  onInteract: () => void;
}

/**
 * Floating context-sensitive interaction prompt (e.g. `[E] Open Wood Gate`).
 * Works via keyboard hotkey and click/tap on touch devices.
 */
export const InteractionPromptHud = memo(function InteractionPromptHud({
  candidate,
  onInteract,
}: InteractionPromptHudProps) {
  if (!candidate) {
    return null;
  }

  return (
    <Button
      type="button"
      size="sm"
      position="absolute"
      bottom="max(9.5rem, env(safe-area-inset-bottom, 0px))"
      left="50%"
      transform="translateX(-50%)"
      zIndex={25}
      minH="40px"
      px={3.5}
      borderRadius="full"
      bg="var(--palisade-hud-bg)"
      borderWidth="1.5px"
      borderColor="var(--palisade-gold-top)"
      color="var(--palisade-text)"
      boxShadow="0 10px 26px rgba(0, 0, 0, 0.45)"
      backdropFilter="blur(8px)"
      _hover={{ bg: 'var(--palisade-row-hover)' }}
      aria-label={`${candidate.promptLabel} (${candidate.hotkey})`}
      onClick={onInteract}
    >
      <HStack gap={2}>
        <Badge
          bg="banner.500"
          color="stone.900"
          fontWeight="800"
          fontSize="xs"
          px={1.5}
          py={0.5}
          borderRadius="sm"
        >
          {candidate.hotkey}
        </Badge>
        <Text fontSize="xs" fontWeight="600">
          {candidate.promptLabel}
        </Text>
      </HStack>
    </Button>
  );
});
