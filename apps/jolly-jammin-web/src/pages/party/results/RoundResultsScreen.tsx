import { MINIGAME_REGISTRY, TIMINGS, isMinigameId } from '@average.dev/jolly-jammin-shared';
import { usePartySnapshot, usePartyStoreInstance } from '../../../state/usePartyStore';
import { RoundResults } from './RoundResults';
import { buildPlacementRows } from './standings';

export function getRoundFooter(
  modeKind: 'tournament' | 'single',
  isFinalRound: boolean,
  seconds: number,
  autoRetryEnabled = false,
): string {
  if (modeKind === 'single') {
    return autoRetryEnabled
      ? `Playing again in ${Math.max(0, seconds)}s…`
      : 'Waiting for the leader to try again or return to the lobby.';
  }
  return isFinalRound ? `Final results in ${seconds}s…` : `Next game in ${seconds}s…`;
}

/** Container: reads the snapshot and renders the round results / single-game winner screen. */
export function RoundResultsScreen() {
  const store = usePartyStoreInstance();
  const snapshot = usePartySnapshot();
  const rows = buildPlacementRows(snapshot.lastPlacements, snapshot.players, snapshot.scores);
  const game = isMinigameId(snapshot.currentMinigameId) ? MINIGAME_REGISTRY[snapshot.currentMinigameId] : null;
  const isFinalRound = snapshot.roundIndex + 1 >= snapshot.roundCount;
  const isSingle = snapshot.modeKind === 'single';
  const clampedDelay = Math.max(TIMINGS.minAutoRetrySeconds, snapshot.autoRetryDelaySeconds);

  return (
    <RoundResults
      rows={rows}
      selfSessionId={snapshot.selfSessionId}
      minigameName={game ? game.name : 'Minigame'}
      minigameIcon={game?.iconKey ?? 'flag'}
      showTotals={snapshot.modeKind === 'tournament'}
      footer={getRoundFooter(snapshot.modeKind, isFinalRound, snapshot.phaseSeconds, snapshot.autoRetryEnabled)}
      singleGame={
        isSingle
          ? {
              isLeader: snapshot.isLeader,
              autoRetryEnabled: snapshot.autoRetryEnabled,
              autoRetryDelaySeconds: clampedDelay,
              onTryAgain: () => store.tryAgain(),
              onReturnToLobby: () => store.returnToLobby(),
              onToggleAutoRetry: (enabled) => store.setAutoRetry(enabled, clampedDelay),
              onChangeAutoDelay: (delaySeconds) =>
                store.setAutoRetry(
                  snapshot.autoRetryEnabled,
                  Math.max(TIMINGS.minAutoRetrySeconds, delaySeconds),
                ),
            }
          : undefined
      }
    />
  );
}
