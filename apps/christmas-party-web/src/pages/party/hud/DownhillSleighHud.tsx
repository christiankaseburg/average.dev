import { Box, Flex } from '@chakra-ui/react';
import { useMemo } from 'react';
import { getDownhillTrackBundle } from '../../../game/minigames/downhill-sleigh/downhillWorld';
import { ItemSlot } from './ItemSlot';
import { SleighMinimap } from './SleighMinimap';
import { ordinal } from './SleighRaceHud';
import { StatPill } from './StatPill';
import { formatTime } from './hudUtils';
import type { HudProps } from './types';

const PLACE_COLORS: Readonly<Record<number, string>> = {
  1: '#ffc933',
  2: '#c9d6e2',
  3: '#d89560',
};

const KEYFRAMES = `
@keyframes downhillPop { 0% { transform: scale(0.6); } 60% { transform: scale(1.16); } 100% { transform: scale(1); } }
`;

/** HUD for Downhill Sleigh: progress %, timer, place badge, open-course corner minimap, and item slot. */
export function DownhillSleighHud({ snapshot }: HudProps) {
  const { built } = getDownhillTrackBundle();
  const self = snapshot.players.find((p) => p.sessionId === snapshot.selfSessionId);
  const racer = self?.racer ?? null;
  const place = racer?.place ?? 0;
  const finished = (racer?.finishTime ?? 0) > 0;
  const percent = Math.round(Math.min(1, Math.max(0, self?.progress ?? 0)) * 100);
  const placeColor = PLACE_COLORS[place] ?? '#9ad7f5';
  const badgeStyle = useMemo(() => ({ animation: 'downhillPop 0.35s ease-out' }), []);

  return (
    <>
      <style>{KEYFRAMES}</style>
      <Flex position="absolute" top="3" left="50%" transform="translateX(-50%)" gap="2" wrap="wrap" justify="center">
        <StatPill label="Course progress">🏔️ {percent}%</StatPill>
        <StatPill label="Elapsed time">⏱ {formatTime(snapshot.roundSeconds)}</StatPill>
      </Flex>

      <Box
        key={place}
        position="absolute"
        left="3"
        bottom={{ base: 'auto', md: '4' }}
        top={{ base: '84px', md: 'auto' }}
        bg={placeColor}
        color="pine.900"
        borderRadius="2xl"
        boxShadow="card"
        borderWidth="4px"
        borderColor="white"
        px="4"
        py="1"
        fontWeight="900"
        fontSize={{ base: '3xl', md: '5xl' }}
        lineHeight="1.1"
        style={badgeStyle}
        data-testid="place-badge"
      >
        {finished ? '🏆 ' : ''}
        {ordinal(place)}
      </Box>

      <Flex position="absolute" right="3" top={{ base: '72px', md: '3' }} direction="column" align="flex-end" gap="2">
        <SleighMinimap players={snapshot.players} selfSessionId={snapshot.selfSessionId} track={built} closed={false} />
        <ItemSlot item={racer?.item ?? ''} charges={racer?.itemCharges ?? 0} />
      </Flex>
    </>
  );
}
