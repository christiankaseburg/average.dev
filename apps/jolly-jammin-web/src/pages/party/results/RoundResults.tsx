import { Box, Button, Flex, Heading, IconButton, Stack, Text } from '@chakra-ui/react';
import { TIMINGS } from '@average.dev/jolly-jammin-shared';
import { motion } from 'framer-motion';
import { getSeasonTheme, resolveActiveSeason } from '../../../season/season';
import { useSettings } from '../../../settings/settingsStore';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { ConfettiBurst } from '../../../ui/ConfettiBurst';
import { GameIcon, type GameIconName } from '../../../ui/GameIcon';
import { GlassCard } from '../../../ui/GlassCard';
import { PlayerBadgeRow } from '../../../ui/LobbyPrimitives';
import { SeasonalBackdrop } from '../../../ui/SeasonalBackdrop';
import type { PlacementRow } from './standings';

export interface SingleGameControls {
  isLeader: boolean;
  autoRetryEnabled: boolean;
  autoRetryDelaySeconds: number;
  onTryAgain: () => void;
  onReturnToLobby: () => void;
  onToggleAutoRetry: (enabled: boolean) => void;
  onChangeAutoDelay: (delaySeconds: number) => void;
}

export interface RoundResultsProps {
  rows: readonly PlacementRow[];
  selfSessionId: string;
  minigameName: string;
  minigameIcon?: GameIconName;
  /** Show running totals (tournament only). */
  showTotals: boolean;
  footer: string;
  /** Present in single-game mode to celebrate the winner and provide retry/auto controls. */
  singleGame?: SingleGameControls;
}

const MEDAL_ICONS: Readonly<Record<number, GameIconName>> = {
  1: 'medal_1',
  2: 'medal_2',
  3: 'medal_3',
  4: 'medal_4',
};

export function placementLabel(placement: number): string {
  return `${placement}th`;
}

function WinnerBanner({ rows }: { rows: readonly PlacementRow[] }) {
  const winners = rows.filter((r) => r.placement === 1);
  if (winners.length === 0) return null;
  const label =
    winners.length === 1
      ? `${winners[0].name} wins!`
      : `${winners.map((w) => w.name).join(' & ')} win!`;

  return (
    <Stack align="center" gap="2" mb="4" data-testid="single-game-winner">
      <GameIcon name="crown" size={38} />
      <Flex gap="2" justify="center" wrap="wrap">
        {winners.map((winner) => (
          <Box key={winner.sessionId} borderRadius="full" boxShadow="glow">
            <CharacterAvatar characterId={winner.characterId} size={76} />
          </Box>
        ))}
      </Flex>
      <Heading size="2xl" color="cranberry.600" textAlign="center">
        {label}
      </Heading>
    </Stack>
  );
}

export function RoundResults({
  rows,
  selfSessionId,
  minigameName,
  minigameIcon = 'flag',
  showTotals,
  footer,
  singleGame,
}: RoundResultsProps) {
  const settings = useSettings();
  const season = resolveActiveSeason(settings.seasonPreview);
  const theme = getSeasonTheme(season);
  const clampedDelay = singleGame
    ? Math.max(TIMINGS.minAutoRetrySeconds, singleGame.autoRetryDelaySeconds)
    : TIMINGS.minAutoRetrySeconds;

  return (
    <Box
      position="relative"
      h="100dvh"
      display="grid"
      placeItems="center"
      p="4"
      overflowY="auto"
      bgImage={theme.backgroundGradient}
    >
      <SeasonalBackdrop season={season} count={22} />
      {singleGame ? <ConfettiBurst /> : null}
      <GlassCard
        position="relative"
        zIndex={1}
        w="full"
        maxW="560px"
        borderColor={theme.modal.borderColor}
        data-season={season}
        aria-label="Round results"
      >
        <Heading
          size="3xl"
          textAlign="center"
          color="cranberry.600"
          display="flex"
          alignItems="center"
          justifyContent="center"
          gap="2"
        >
          <GameIcon name={singleGame ? 'trophy' : 'flag'} size={34} />
          {singleGame ? 'Game Over!' : 'Round over!'}
        </Heading>
        <Flex align="center" justify="center" gap="1.5" color="text.muted" mt="1" mb="4">
          <GameIcon name={minigameIcon} size={20} />
          <Text>{minigameName}</Text>
        </Flex>

        {singleGame ? <WinnerBanner rows={rows} /> : null}

        <Flex as="ol" direction="column" gap="2" p="0" m="0">
          {rows.map((row, index) => {
            const medal = MEDAL_ICONS[row.placement];
            return (
              <motion.li
                key={row.sessionId}
                initial={{ opacity: 0, x: -30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
                style={{ listStyle: 'none' }}
              >
                <PlayerBadgeRow
                  name={row.name}
                  characterId={row.characterId}
                  isSelf={row.sessionId === selfSessionId}
                  highlight={row.placement === 1}
                  avatarSize={48}
                  leftSlot={
                    <Flex
                      w="12"
                      justify="center"
                      fontSize="xl"
                      fontWeight="700"
                      aria-label={`Place ${row.placement}`}
                    >
                      {medal ? <GameIcon name={medal} size={32} /> : placementLabel(row.placement)}
                    </Flex>
                  }
                  rightSlot={
                    <Box textAlign="right">
                      <Text fontWeight="700" color="pine.600" fontSize="lg">
                        +{row.points}
                      </Text>
                      {showTotals ? (
                        <Text fontSize="xs" color="text.muted">
                          Total {row.total}
                        </Text>
                      ) : null}
                    </Box>
                  }
                />
              </motion.li>
            );
          })}
        </Flex>

        {singleGame && singleGame.isLeader ? (
          <Stack gap="2.5" mt="5">
            <Flex direction={{ base: 'column', sm: 'row' }} gap="2.5" w="full">
              <Button
                w={{ base: 'full', sm: 'auto' }}
                flex={{ base: 'none', sm: '1' }}
                colorPalette="pine"
                size={{ base: 'md', sm: 'lg' }}
                px={{ base: '4', sm: '6' }}
                whiteSpace="nowrap"
                onClick={singleGame.onTryAgain}
              >
                <GameIcon name="repeat" size={18} />
                Try Again
              </Button>
              <Button
                w={{ base: 'full', sm: 'auto' }}
                flex={{ base: 'none', sm: '1' }}
                variant="outline"
                colorPalette="cranberry"
                size={{ base: 'md', sm: 'lg' }}
                px={{ base: '4', sm: '6' }}
                whiteSpace="nowrap"
                onClick={singleGame.onReturnToLobby}
              >
                <GameIcon name="home" size={18} />
                Back to Lobby
              </Button>
            </Flex>
            <Flex
              align="center"
              justify={{ base: 'center', sm: 'space-between' }}
              gap="2.5"
              wrap="wrap"
              bg="snow.100"
              borderRadius="2xl"
              borderWidth="2px"
              borderColor="snow.300"
              p="2.5"
              px="3"
            >
              <Button
                size="sm"
                colorPalette={singleGame.autoRetryEnabled ? 'pine' : 'ice'}
                variant={singleGame.autoRetryEnabled ? 'solid' : 'outline'}
                aria-pressed={singleGame.autoRetryEnabled}
                onClick={() => singleGame.onToggleAutoRetry(!singleGame.autoRetryEnabled)}
              >
                <GameIcon name="auto" size={18} />
                Auto: {singleGame.autoRetryEnabled ? 'On' : 'Off'}
              </Button>
              <Flex align="center" gap="2">
                <Text fontSize="sm" fontWeight="600" color="pine.800">
                  Loop timer
                </Text>
                <IconButton
                  aria-label="Decrease auto timer"
                  size="sm"
                  variant="outline"
                  colorPalette="pine"
                  disabled={clampedDelay <= TIMINGS.minAutoRetrySeconds}
                  onClick={() =>
                    singleGame.onChangeAutoDelay(
                      Math.max(TIMINGS.minAutoRetrySeconds, clampedDelay - 1),
                    )
                  }
                >
                  −
                </IconButton>
                <Text minW="38px" textAlign="center" fontWeight="700" color="pine.900" data-testid="auto-delay-value">
                  {clampedDelay}s
                </Text>
                <IconButton
                  aria-label="Increase auto timer"
                  size="sm"
                  variant="outline"
                  colorPalette="pine"
                  disabled={clampedDelay >= TIMINGS.maxAutoRetrySeconds}
                  onClick={() =>
                    singleGame.onChangeAutoDelay(
                      Math.min(TIMINGS.maxAutoRetrySeconds, clampedDelay + 1),
                    )
                  }
                >
                  +
                </IconButton>
              </Flex>
            </Flex>
          </Stack>
        ) : null}

        <Text mt="4" textAlign="center" color="text.muted" role="status">
          {footer}
        </Text>
      </GlassCard>
    </Box>
  );
}
