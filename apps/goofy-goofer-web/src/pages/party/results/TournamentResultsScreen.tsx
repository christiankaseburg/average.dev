import { usePartySnapshot, usePartyStoreInstance } from '../../../state/usePartyStore';
import { TournamentResults } from './TournamentResults';
import { computeStandings } from './standings';

/** Container for the final tournament podium. */
export function TournamentResultsScreen() {
  const store = usePartyStoreInstance();
  const snapshot = usePartySnapshot();
  return (
    <TournamentResults
      standings={computeStandings(snapshot.players, snapshot.scores)}
      selfSessionId={snapshot.selfSessionId}
      isLeader={snapshot.isLeader}
      secondsLeft={snapshot.phaseSeconds}
      onReturnToLobby={() => store.returnToLobby()}
    />
  );
}
