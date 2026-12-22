import { MINIGAME_REGISTRY, isMinigameId } from '@average.dev/christmas-party-shared';
import { usePartySnapshot } from '../../../state/usePartyStore';
import { RoundResults } from './RoundResults';
import { buildPlacementRows } from './standings';

export function getRoundFooter(
  modeKind: 'tournament' | 'single',
  isFinalRound: boolean,
  seconds: number,
): string {
  if (modeKind === 'single') return `Back to the lobby in ${seconds}s…`;
  return isFinalRound ? `Final results in ${seconds}s…` : `Next game in ${seconds}s…`;
}

/** Container: reads the snapshot and renders the round results overlay. */
export function RoundResultsScreen() {
  const snapshot = usePartySnapshot();
  const rows = buildPlacementRows(snapshot.lastPlacements, snapshot.players, snapshot.scores);
  const game = isMinigameId(snapshot.currentMinigameId) ? MINIGAME_REGISTRY[snapshot.currentMinigameId] : null;
  const isFinalRound = snapshot.roundIndex + 1 >= snapshot.roundCount;
  return (
    <RoundResults
      rows={rows}
      selfSessionId={snapshot.selfSessionId}
      minigameName={game ? `${game.icon} ${game.name}` : 'Minigame'}
      showTotals={snapshot.modeKind === 'tournament'}
      footer={getRoundFooter(snapshot.modeKind, isFinalRound, snapshot.phaseSeconds)}
    />
  );
}
