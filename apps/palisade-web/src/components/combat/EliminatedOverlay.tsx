import { Box, Heading, Image, Stack, Text } from '@chakra-ui/react';
import { LogOut, RotateCcw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useThemePreference } from '../../context/ThemeContext';
import { OrnateModalFrame, Button } from '../ui';

export interface EliminatedOverlayProps {
  visible: boolean;
  allowRespawn?: boolean;
  onRespawn: () => void;
  onResetRound?: () => void;
  onLeaveGame?: () => void;
  canResetRound?: boolean;
}

/**
 * Survivor Mode Death / Downed prompt built on the shared `OrnateModalFrame`.
 */
export function EliminatedOverlay({
  visible,
  allowRespawn = true,
  onRespawn,
  onResetRound,
  onLeaveGame,
  canResetRound = false,
}: EliminatedOverlayProps) {
  const respawnRef = useRef<HTMLButtonElement | null>(null);
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';

  useEffect(() => {
    if (visible) {
      respawnRef.current?.focus();
    }
  }, [visible]);

  if (!visible) {
    return null;
  }

  return (
    <OrnateModalFrame
      ariaLabelledBy="palisade-downed-heading"
      backdropBg="rgba(16, 8, 8, 0.72)"
      frameBg={
        isDark
          ? 'linear-gradient(180deg, #32211e 0%, #1c1211 100%)'
          : 'linear-gradient(180deg, #5c3a32 0%, #38221d 100%)'
      }
      frameBorderColor="#8a4438"
      frameShadow="0 24px 60px rgba(0, 0, 0, 0.75), inset 0 0 0 2px rgba(242, 168, 145, 0.2)"
      laurelColor="#d96a58"
      maxW="380px"
      plaqueBg="linear-gradient(180deg, #c9463b 0%, #871f17 100%)"
      plaqueBorderColor="#e5b05c"
      plaqueColor="#fff3de"
      plaqueTitle="Fallen in Battle"
      zIndex={55}
    >
      <Stack align="center" gap={4} textAlign="center">
        <Box
          bg="#151210"
          borderColor="#c9933c"
          borderRadius="full"
          borderWidth="4px"
          boxShadow="0 8px 24px rgba(0, 0, 0, 0.65), 0 0 22px rgba(214, 79, 60, 0.35)"
          h="108px"
          overflow="hidden"
          w="108px"
        >
          <Image
            alt="Fallen Spartan helmet and shattered shield"
            h="full"
            objectFit="cover"
            src="/assets/ui/death-fallen-emblem.webp"
            w="full"
          />
        </Box>

        <Stack gap={1}>
          <Heading
            as="h2"
            color="#fff2dc"
            fontFamily="heading"
            id="palisade-downed-heading"
            letterSpacing="0.06em"
            size="lg"
            textTransform="uppercase"
          >
            You Were Downed
          </Heading>
          <Text color="#e5d5be" fontSize="xs" lineHeight="1.5">
            {allowRespawn
              ? 'Your health reached 0 HP. Rise again to stay in the fight!'
              : 'Your health reached 0 HP. Respawning is disabled in this mode.'}
          </Text>
        </Stack>

        <Stack gap={2.5} w="full">
          {allowRespawn && (
            <Button
              ref={respawnRef}
              size="lg"
              type="button"
              variant="gold"
              w="full"
              onClick={onRespawn}
            >
              <RotateCcw aria-hidden="true" size={16} />
              Respawn (100 HP)
            </Button>
          )}

          {canResetRound && onResetRound && (
            <Button
              size="sm"
              type="button"
              variant="stone"
              w="full"
              onClick={onResetRound}
            >
              Reset Round for Everyone
            </Button>
          )}

          {onLeaveGame && (
            <Button
              size="sm"
              type="button"
              variant="crimson"
              w="full"
              onClick={onLeaveGame}
            >
              <LogOut aria-hidden="true" size={14} />
              Leave Game
            </Button>
          )}
        </Stack>
      </Stack>
    </OrnateModalFrame>
  );
}
