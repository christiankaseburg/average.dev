import { Flex } from '@chakra-ui/react';
import { StatPill } from './StatPill';
import { formatTime } from './hudUtils';
import type { HudProps } from './types';

export function getPlayersLeft(snapshot: HudProps['snapshot']): number {
  return snapshot.players.filter((p) => p.active).length;
}

export function FrostyTilesHud({ snapshot }: HudProps) {
  const left = getPlayersLeft(snapshot);
  return (
    <Flex position="absolute" top="3" left="50%" transform="translateX(-50%)" gap="2" wrap="wrap" justify="center">
      <StatPill>🧊 Players left: {left}</StatPill>
      <StatPill label="Elapsed time">⏱ {formatTime(snapshot.roundSeconds)}</StatPill>
    </Flex>
  );
}
