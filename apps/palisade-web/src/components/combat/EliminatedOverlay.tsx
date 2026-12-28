import { Box, Button, Heading, Stack, Text } from '@chakra-ui/react';
import { RotateCcw, Skull } from 'lucide-react';

export interface EliminatedOverlayProps {
  visible: boolean;
  onRespawn: () => void;
  onResetRound?: () => void;
  canResetRound?: boolean;
}

export function EliminatedOverlay({
  visible,
  onRespawn,
  onResetRound,
  canResetRound = false,
}: EliminatedOverlayProps) {
  if (!visible) {
    return null;
  }

  return (
    <Box
      role="dialog"
      aria-label="You were downed"
      position="fixed"
      inset={0}
      zIndex={40}
      display="flex"
      alignItems="center"
      justifyContent="center"
      bg="rgba(10, 11, 14, 0.68)"
      backdropFilter="blur(6px)"
      p={4}
    >
      <Stack
        gap={5}
        align="center"
        textAlign="center"
        maxW="sm"
        w="full"
        p={7}
        borderRadius="2xl"
        bg="rgba(29, 31, 34, 0.96)"
        borderWidth="1px"
        borderColor="red.500/50"
        boxShadow="0 28px 64px -20px rgba(0, 0, 0, 0.85)"
      >
        <Box
          w="56px"
          h="56px"
          borderRadius="full"
          display="flex"
          alignItems="center"
          justifyContent="center"
          bg="rgba(239, 68, 68, 0.16)"
          color="red.400"
        >
          <Skull size={28} aria-hidden="true" />
        </Box>

        <Stack gap={1.5}>
          <Heading as="h2" size="xl" color="stone.50">
            You Were Downed
          </Heading>
          <Text color="stone.300" fontSize="sm">
            Your health reached 0 HP. Click respawn when you are ready to rejoin the fight.
          </Text>
        </Stack>

        <Stack gap={2.5} w="full">
          <Button
            w="full"
            size="lg"
            bg="meadow.500"
            color="white"
            _hover={{ opacity: 0.92 }}
            onClick={onRespawn}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Respawn (100 HP)
          </Button>
          {canResetRound && onResetRound && (
            <Button
              w="full"
              variant="outline"
              borderColor="banner.500"
              color="banner.400"
              onClick={onResetRound}
            >
              Reset Round for Everyone
            </Button>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}
