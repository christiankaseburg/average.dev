import { GameIcon } from '../../../ui/GameIcon';
import { HudLayout } from './HudLayout';
import { StatPill } from './StatPill';
import { formatTime } from './hudUtils';
import type { HudProps } from './types';

export function getPlayersLeft(snapshot: HudProps['snapshot']): number {
  return snapshot.players.filter((p) => p.active).length;
}

export function FrostyTilesHud({ snapshot, tournamentCard }: HudProps) {
  const left = getPlayersLeft(snapshot);
  return (
    <HudLayout
      topLeft={
        <>
          {tournamentCard}
          <StatPill label="Elapsed time">
            <GameIcon name="timer" size={16} /> {formatTime(snapshot.roundSeconds)}
          </StatPill>
        </>
      }
      topCenter={
        <StatPill>
          <GameIcon name="frosty_tiles" size={16} /> Players left: {left}
        </StatPill>
      }
    />
  );
}
