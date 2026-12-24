import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { motion } from 'framer-motion';
import { getSeasonTheme, resolveActiveSeason } from '../../../season/season';
import { useSettings } from '../../../settings/settingsStore';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { ConfettiBurst } from '../../../ui/ConfettiBurst';
import { GameIcon, type GameIconName } from '../../../ui/GameIcon';
import { SeasonalBackdrop } from '../../../ui/SeasonalBackdrop';
import { podiumOrder, type Standing } from './standings';

export interface TournamentResultsProps {
  standings: readonly Standing[];
  selfSessionId: string;
  isLeader: boolean;
  secondsLeft: number;
  onReturnToLobby: () => void;
}

const MEDAL_ICONS: Readonly<Record<number, GameIconName>> = {
  1: 'medal_1',
  2: 'medal_2',
  3: 'medal_3',
  4: 'medal_4',
};

export function podiumHeight(rank: number): number {
  return Math.max(70, 190 - (rank - 1) * 40);
}

function PodiumColumn({ standing, isSelf, index }: { standing: Standing; isSelf: boolean; index: number }) {
  const winner = standing.rank === 1;
  const medal = MEDAL_ICONS[standing.rank];
  return (
    <motion.li
      initial={{ opacity: 0, y: 60 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 + index * 0.15, type: 'spring', stiffness: 120 }}
      style={{ listStyle: 'none', flex: '1 1 0', maxWidth: 150, minWidth: 0 }}
      data-testid={`podium-${standing.rank}`}
      data-winner={winner}
    >
      <Flex direction="column" align="center" gap="1">
        {winner ? <GameIcon name="crown" size={32} /> : null}
        <Box borderRadius="full" boxShadow={winner ? 'glow' : undefined}>
          <CharacterAvatar characterId={standing.characterId} size={winner ? 88 : 68} />
        </Box>
        <Text fontWeight="700" color="pine.900" maxW="full" truncate>
          {standing.name}
          {isSelf ? ' (you)' : ''}
        </Text>
        <Flex
          direction="column"
          align="center"
          justify="flex-start"
          pt="2"
          w="full"
          h={`${podiumHeight(standing.rank)}px`}
          borderTopRadius="xl"
          bgGradient="to-b"
          gradientFrom={winner ? 'gold.300' : 'ice.200'}
          gradientTo={winner ? 'gold.500' : 'ice.400'}
          boxShadow={winner ? 'glow' : 'card'}
        >
          {medal ? (
            <Box aria-label={`Rank ${standing.rank}`}>
              <GameIcon name={medal} size={36} />
            </Box>
          ) : (
            <Text fontSize="2xl" fontWeight="800" lineHeight="1" aria-label={`Rank ${standing.rank}`}>
              {standing.rank}th
            </Text>
          )}
          <Text fontWeight="700" color="pine.900" fontSize="xl">
            {standing.score} pts
          </Text>
        </Flex>
      </Flex>
    </motion.li>
  );
}

export function TournamentResults({
  standings,
  selfSessionId,
  isLeader,
  secondsLeft,
  onReturnToLobby,
}: TournamentResultsProps) {
  const settings = useSettings();
  const season = resolveActiveSeason(settings.seasonPreview);
  const theme = getSeasonTheme(season);
  const ordered = podiumOrder(standings);
  const winners = standings.filter((s) => s.rank === 1);
  const winnerText =
    winners.length === 1 ? `${winners[0].name} wins!` : `${winners.map((w) => w.name).join(' & ')} win!`;

  return (
    <Box
      position="relative"
      h="100dvh"
      overflowY="auto"
      overflowX="hidden"
      display="grid"
      placeItems="center"
      p="4"
      bgImage={theme.backgroundGradient}
      data-season={season}
    >
      <SeasonalBackdrop season={season} count={18} />
      <ConfettiBurst />
      <Flex position="relative" zIndex={1} direction="column" align="center" gap="6" w="full" maxW="720px" py="6">
        <Heading size="4xl" color="cranberry.600" textAlign="center" display="flex" alignItems="center" gap="3">
          <GameIcon name="trophy" size={44} />
          {winnerText}
        </Heading>
        <Flex as="ol" align="flex-end" justify="center" gap="3" w="full" p="0" m="0" aria-label="Final standings">
          {ordered.map((standing, index) => (
            <PodiumColumn
              key={standing.sessionId}
              standing={standing}
              isSelf={standing.sessionId === selfSessionId}
              index={index}
            />
          ))}
        </Flex>
        {isLeader ? (
          <Button colorPalette="cranberry" size="xl" onClick={onReturnToLobby}>
            <GameIcon name="home" size={22} />
            Back to lobby
          </Button>
        ) : null}
        <Text color="text.muted" role="status">
          {isLeader ? 'Or wait' : 'Heading back'} — returning to the lobby in {secondsLeft}s…
        </Text>
      </Flex>
    </Box>
  );
}
