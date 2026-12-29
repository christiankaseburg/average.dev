import { Box, Flex, Heading, Image, Stack, Text } from '@chakra-ui/react';
import { LogOut, RotateCcw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useThemePreference } from '../../context/ThemeContext';
import {
  LaurelBranchSvg,
  PalisadeButton,
  StoneCornerMedallionSvg,
} from '../ui';

export interface EliminatedOverlayProps {
  visible: boolean;
  onRespawn: () => void;
  onResetRound?: () => void;
  onLeaveGame?: () => void;
  canResetRound?: boolean;
}

/**
 * Survivor Mode Death / Downed prompt styled in the carved timber, Greek-key
 * meander corner, and bronze medallion frame featuring the Nano Banana fallen
 * Spartan warrior emblem artwork.
 */
export function EliminatedOverlay({
  visible,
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
    <Flex
      role="dialog"
      aria-modal="true"
      aria-labelledby="palisade-downed-heading"
      position="fixed"
      inset={0}
      zIndex={55}
      align="center"
      justify="center"
      bg="rgba(16, 8, 8, 0.72)"
      backdropFilter="blur(5px)"
      p={4}
      overscrollBehavior="contain"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <Box position="relative" w="full" maxW="380px">
        {/* Top laurel crown */}
        <Flex justify="center" mb="-8px" position="relative" zIndex={3} pointerEvents="none">
          <Box
            display="inline-flex"
            gap={1}
            color="#d96a58"
            filter="drop-shadow(0 2px 4px rgba(0,0,0,0.6))"
          >
            <Box transform="rotate(-12deg)">
              <LaurelBranchSvg />
            </Box>
            <Box transform="rotate(12deg)">
              <LaurelBranchSvg flip />
            </Box>
          </Box>
        </Flex>

        <Box
          position="relative"
          borderRadius="xl"
          bg={
            isDark
              ? 'linear-gradient(180deg, #32211e 0%, #1c1211 100%)'
              : 'linear-gradient(180deg, #5c3a32 0%, #38221d 100%)'
          }
          borderWidth="5px"
          borderColor="#8a4438"
          boxShadow="0 24px 60px rgba(0, 0, 0, 0.75), inset 0 0 0 2px rgba(242, 168, 145, 0.2)"
          pt={8}
          pb={5}
          px={5}
        >
          {/* Greek-key meander bronze corners */}
          <Box aria-hidden="true" position="absolute" top="-10px" left="-10px" zIndex={4} pointerEvents="none">
            <StoneCornerMedallionSvg corner="tl" variant="meander" isDark={isDark} />
          </Box>
          <Box aria-hidden="true" position="absolute" top="-10px" right="-10px" zIndex={4} pointerEvents="none">
            <StoneCornerMedallionSvg corner="tr" variant="meander" isDark={isDark} />
          </Box>
          <Box aria-hidden="true" position="absolute" bottom="-10px" left="-10px" zIndex={4} pointerEvents="none">
            <StoneCornerMedallionSvg corner="bl" variant="meander" isDark={isDark} />
          </Box>
          <Box aria-hidden="true" position="absolute" bottom="-10px" right="-10px" zIndex={4} pointerEvents="none">
            <StoneCornerMedallionSvg corner="br" variant="meander" isDark={isDark} />
          </Box>

          {/* Top crimson/gold plaque */}
          <Flex
            justify="center"
            position="absolute"
            top="-20px"
            left={0}
            right={0}
            zIndex={5}
            pointerEvents="none"
          >
            <Box
              px={5}
              py={1}
              borderRadius="lg"
              bg="linear-gradient(180deg, #c9463b 0%, #871f17 100%)"
              borderWidth="2.5px"
              borderColor="#e5b05c"
              boxShadow="0 6px 16px rgba(0, 0, 0, 0.5)"
            >
              <Text
                fontFamily="heading"
                fontSize="xs"
                fontWeight="900"
                letterSpacing="0.16em"
                color="#fff3de"
                textTransform="uppercase"
                whiteSpace="nowrap"
              >
                Fallen in Battle
              </Text>
            </Box>
          </Flex>

          <Stack gap={4} align="center" textAlign="center">
            {/* Circular bronze-ringed Nano Banana fallen warrior emblem */}
            <Box
              w="108px"
              h="108px"
              borderRadius="full"
              overflow="hidden"
              borderWidth="4px"
              borderColor="#c9933c"
              boxShadow="0 8px 24px rgba(0, 0, 0, 0.65), 0 0 22px rgba(214, 79, 60, 0.35)"
              bg="#151210"
            >
              <Image
                src="/assets/ui/death-fallen-emblem.webp"
                alt="Fallen Spartan helmet and shattered shield"
                w="full"
                h="full"
                objectFit="cover"
              />
            </Box>

            <Stack gap={1}>
              <Heading
                as="h2"
                id="palisade-downed-heading"
                size="lg"
                fontFamily="heading"
                color="#fff2dc"
                letterSpacing="0.06em"
                textTransform="uppercase"
              >
                You Were Downed
              </Heading>
              <Text color="#e5d5be" fontSize="xs" lineHeight="1.5">
                Your health reached 0 HP. Rise again to hold the palisade walls!
              </Text>
            </Stack>

            <Stack gap={2.5} w="full">
              <PalisadeButton
                ref={respawnRef}
                type="button"
                variant="gold"
                size="lg"
                w="full"
                onClick={onRespawn}
              >
                <RotateCcw size={16} aria-hidden="true" />
                Respawn (100 HP)
              </PalisadeButton>

              {canResetRound && onResetRound && (
                <PalisadeButton
                  type="button"
                  variant="stone"
                  size="sm"
                  w="full"
                  onClick={onResetRound}
                >
                  Reset Round for Everyone
                </PalisadeButton>
              )}

              {onLeaveGame && (
                <PalisadeButton
                  type="button"
                  variant="crimson"
                  size="sm"
                  w="full"
                  onClick={onLeaveGame}
                >
                  <LogOut size={14} aria-hidden="true" />
                  Leave Game
                </PalisadeButton>
              )}
            </Stack>
          </Stack>
        </Box>
      </Box>
    </Flex>
  );
}
