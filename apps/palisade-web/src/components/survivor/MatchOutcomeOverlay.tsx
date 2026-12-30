import { Box, Heading, HStack, Image, Stack, Text } from '@chakra-ui/react';
import { RotateCcw, Skull } from 'lucide-react';
import type { WavePhase } from '@average.dev/palisade-shared';
import type { TowerDefensePlayerSnapshot } from '../../network/RoomBridge';
import { useThemePreference } from '../../context/ThemeContext';
import { OrnateModalFrame, Button } from '../ui';

export interface MatchOutcomeOverlayProps {
  wavePhase: WavePhase;
  waveNumber: number;
  baseHp: number;
  canResetRound: boolean;
  titleOverride?: string;
  subtitleOverride?: string;
  tdStandings?: readonly TowerDefensePlayerSnapshot[];
  onResetRound: () => void;
  onBackToLobby: () => void;
  onLeaveParty?: () => void;
}

/**
 * Victory / Defeat modal overlay for Survivor & Tower Defense modes built on `OrnateModalFrame`.
 * "Back to Lobby" returns the party cleanly to a fresh Room Lobby; "Leave Party" exits to /game.
 */
export function MatchOutcomeOverlay({
  wavePhase,
  waveNumber,
  baseHp,
  canResetRound,
  titleOverride,
  subtitleOverride,
  tdStandings,
  onResetRound,
  onBackToLobby,
  onLeaveParty,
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

  const defaultTitle = isVictory ? 'Victory!' : 'The Keep Has Fallen';
  const defaultSubtitle = isVictory
    ? `You defended the Medieval Keep through Wave ${waveNumber} with ${Math.round(baseHp)} HP remaining.`
    : `Your defenses held until Wave ${waveNumber}. Rebuild and try again!`;

  return (
    <OrnateModalFrame
      ariaLabel={isVictory ? 'Victory' : 'Defeat'}
      backdropBg={isVictory ? 'rgba(12, 16, 26, 0.72)' : 'rgba(18, 8, 8, 0.76)'}
      frameBg={
        isVictory
          ? isDark
            ? 'linear-gradient(180deg, #242d3d 0%, #151b26 100%)'
            : 'linear-gradient(180deg, #4b3d28 0%, #2f2518 100%)'
          : isDark
            ? 'linear-gradient(180deg, #32211e 0%, #1c1211 100%)'
            : 'linear-gradient(180deg, #5c3a32 0%, #38221d 100%)'
      }
      frameBorderColor={isVictory ? '#c9963f' : '#8a4438'}
      laurelColor={isVictory ? '#f2be54' : '#d96a58'}
      maxW={tdStandings && tdStandings.length > 0 ? '480px' : '420px'}
      plaqueBg={
        isVictory
          ? 'linear-gradient(180deg, #f5be54 0%, #c7831b 100%)'
          : 'linear-gradient(180deg, #c9463b 0%, #871f17 100%)'
      }
      plaqueBorderColor={isVictory ? '#5c3605' : '#e5b05c'}
      plaqueColor={isVictory ? '#281703' : '#fff3de'}
      plaqueTitle={isVictory ? 'Victory' : 'Defeat'}
      zIndex={56}
    >
      <Stack align="center" gap={4} textAlign="center">
        <Box
          bg={isVictory ? '#121826' : '#151210'}
          borderColor={isVictory ? '#f2be54' : '#c9933c'}
          borderRadius="full"
          borderWidth="4px"
          boxShadow={
            isVictory
              ? '0 8px 24px rgba(0, 0, 0, 0.65), 0 0 28px rgba(242, 190, 84, 0.4)'
              : '0 8px 24px rgba(0, 0, 0, 0.65), 0 0 22px rgba(214, 79, 60, 0.35)'
          }
          h="116px"
          overflow="hidden"
          w="116px"
        >
          <Image alt={emblemAlt} h="full" objectFit="cover" src={emblemSrc} w="full" />
        </Box>

        <Stack gap={1}>
          <Heading
            as="h2"
            color={isVictory ? '#ffe59c' : '#fff2dc'}
            fontFamily="heading"
            letterSpacing="0.06em"
            size="xl"
            textTransform="uppercase"
          >
            {titleOverride ?? defaultTitle}
          </Heading>
          <Text color="#e5d5be" fontSize="sm" lineHeight="1.5">
            {subtitleOverride ?? defaultSubtitle}
          </Text>
        </Stack>

        {tdStandings && tdStandings.length > 0 && (
          <Stack
            bg="rgba(0, 0, 0, 0.32)"
            borderColor="rgba(217, 173, 102, 0.3)"
            borderRadius="lg"
            borderWidth="1px"
            gap={1.5}
            p={3}
            w="full"
          >
            {tdStandings.map((p) => (
              <HStack key={p.sessionId} justify="space-between" w="full">
                <HStack gap={2}>
                  <Box bg={p.color} borderRadius="full" h="8px" w="8px" />
                  {p.eliminated && <Skull aria-hidden="true" color="#f87171" size={12} />}
                  <Text
                    color={p.eliminated ? '#fca5a5' : '#fff2d6'}
                    fontSize="xs"
                    fontWeight="700"
                    textDecoration={p.eliminated ? 'line-through' : 'none'}
                  >
                    {p.name}
                  </Text>
                </HStack>
                <Text color="#e5d5be" fontSize="xs" fontVariantNumeric="tabular-nums">
                  {p.kills} Kills · {p.totalGoldEarned}g
                </Text>
              </HStack>
            ))}
          </Stack>
        )}

        <Stack gap={2} pt={1} w="full">
          {canResetRound && (
            <Button
              size="lg"
              type="button"
              variant="gold"
              w="full"
              onClick={onResetRound}
            >
              <RotateCcw aria-hidden="true" size={15} />
              Play Again
            </Button>
          )}
          {canResetRound && (
            <Button
              size="md"
              type="button"
              variant="stone"
              w="full"
              onClick={onBackToLobby}
            >
              Back to Lobby
            </Button>
          )}
          {onLeaveParty && (
            <Button
              size="sm"
              type="button"
              variant="stone"
              w="full"
              onClick={onLeaveParty}
            >
              Leave Party
            </Button>
          )}
        </Stack>
      </Stack>
    </OrnateModalFrame>
  );
}
