import { Box, Flex, Heading, Image, Stack, Text } from '@chakra-ui/react';
import { RotateCcw } from 'lucide-react';
import type { WavePhase } from '@average.dev/palisade-shared';
import { useThemePreference } from '../../context/ThemeContext';
import {
  LaurelBranchSvg,
  PalisadeButton,
  StoneCornerMedallionSvg,
} from '../ui';

export interface MatchOutcomeOverlayProps {
  wavePhase: WavePhase;
  waveNumber: number;
  baseHp: number;
  canResetRound: boolean;
  onResetRound: () => void;
  onBackToLobby: () => void;
}

/**
 * Victory / Defeat modal overlay for Survivor Wave Defense matches styled in
 * the carved timber & Greek-key meander frame with Nano Banana emblems.
 */
export function MatchOutcomeOverlay({
  wavePhase,
  waveNumber,
  baseHp,
  canResetRound,
  onResetRound,
  onBackToLobby,
}: MatchOutcomeOverlayProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';

  if (wavePhase !== 'victory' && wavePhase !== 'defeat') {
    return null;
  }

  const isVictory = wavePhase === 'victory';
  const emblemSrc = isVictory
    ? '/assets/ui/victory-laurel-emblem.webp'
    : '/assets/ui/death-fallen-emblem.webp';
  const emblemAlt = isVictory
    ? 'Golden Spartan victory crest encircled by olive laurels'
    : 'Fallen Spartan helmet and shattered shield';

  return (
    <Flex
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Victory' : 'Defeat'}
      position="fixed"
      inset={0}
      zIndex={56}
      align="center"
      justify="center"
      bg={isVictory ? 'rgba(12, 16, 26, 0.72)' : 'rgba(18, 8, 8, 0.76)'}
      backdropFilter="blur(5px)"
      p={4}
      overscrollBehavior="contain"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <Box position="relative" w="full" maxW="420px">
        <Flex justify="center" mb="-8px" position="relative" zIndex={3} pointerEvents="none">
          <Box
            display="inline-flex"
            gap={1}
            color={isVictory ? '#f2be54' : '#d96a58'}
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
            isVictory
              ? isDark
                ? 'linear-gradient(180deg, #242d3d 0%, #151b26 100%)'
                : 'linear-gradient(180deg, #4b3d28 0%, #2f2518 100%)'
              : isDark
                ? 'linear-gradient(180deg, #32211e 0%, #1c1211 100%)'
                : 'linear-gradient(180deg, #5c3a32 0%, #38221d 100%)'
          }
          borderWidth="5px"
          borderColor={isVictory ? '#c9963f' : '#8a4438'}
          boxShadow="0 24px 60px rgba(0, 0, 0, 0.75)"
          pt={8}
          pb={5}
          px={6}
        >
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
              px={6}
              py={1}
              borderRadius="lg"
              bg={
                isVictory
                  ? 'linear-gradient(180deg, #f5be54 0%, #c7831b 100%)'
                  : 'linear-gradient(180deg, #c9463b 0%, #871f17 100%)'
              }
              borderWidth="2.5px"
              borderColor={isVictory ? '#5c3605' : '#e5b05c'}
              boxShadow="0 6px 16px rgba(0, 0, 0, 0.5)"
            >
              <Text
                fontFamily="heading"
                fontSize="sm"
                fontWeight="900"
                letterSpacing="0.18em"
                color={isVictory ? '#281703' : '#fff3de'}
                textTransform="uppercase"
              >
                {isVictory ? 'Victory' : 'Defeat'}
              </Text>
            </Box>
          </Flex>

          <Stack gap={4} align="center" textAlign="center">
            <Box
              w="120px"
              h="120px"
              borderRadius="full"
              overflow="hidden"
              borderWidth="4px"
              borderColor={isVictory ? '#f2be54' : '#c9933c'}
              boxShadow={
                isVictory
                  ? '0 8px 24px rgba(0, 0, 0, 0.65), 0 0 28px rgba(242, 190, 84, 0.4)'
                  : '0 8px 24px rgba(0, 0, 0, 0.65), 0 0 22px rgba(214, 79, 60, 0.35)'
              }
              bg={isVictory ? '#121826' : '#151210'}
            >
              <Image
                src={emblemSrc}
                alt={emblemAlt}
                w="full"
                h="full"
                objectFit="cover"
              />
            </Box>

            <Stack gap={1}>
              <Heading
                as="h2"
                size="xl"
                fontFamily="heading"
                color={isVictory ? '#ffe59c' : '#fff2dc'}
                letterSpacing="0.06em"
                textTransform="uppercase"
              >
                {isVictory ? 'Victory!' : 'The Keep Has Fallen'}
              </Heading>
              <Text fontSize="sm" color="#e5d5be" lineHeight="1.5">
                {isVictory
                  ? `You defended the Medieval Keep through Wave ${waveNumber} with ${Math.round(baseHp)} HP remaining.`
                  : `Your defenses held until Wave ${waveNumber}. Rebuild and try again!`}
              </Text>
            </Stack>

            <Stack gap={2.5} w="full" pt={1}>
              {canResetRound && (
                <PalisadeButton
                  type="button"
                  variant="gold"
                  size="lg"
                  w="full"
                  onClick={onResetRound}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Play Again
                </PalisadeButton>
              )}
              <PalisadeButton
                type="button"
                variant="stone"
                size="md"
                w="full"
                onClick={onBackToLobby}
              >
                Back to Lobby
              </PalisadeButton>
            </Stack>
          </Stack>
        </Box>
      </Box>
    </Flex>
  );
}
