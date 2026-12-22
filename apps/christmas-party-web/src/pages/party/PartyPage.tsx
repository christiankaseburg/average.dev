import { Box } from '@chakra-ui/react';
import { Suspense, lazy, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { usePartyActions } from '../../providers/partyActionsContext';
import { settingsStore, useSettings } from '../../settings/settingsStore';
import type { PartySnapshot } from '../../state/partyStore';
import { usePartySnapshot } from '../../state/usePartyStore';
import { FullScreenMessage } from '../../ui/FullScreenMessage';
import { NameDialog } from '../../ui/NameDialog';
import { CountdownOverlay } from './hud/CountdownOverlay';
import { GameHud } from './hud/GameHud';
import { LoadingOverlay } from './hud/LoadingOverlay';
import { LobbyView } from './lobby/LobbyView';
import { PartyEndedDialog } from './PartyEndedDialog';
import { PauseOverlay } from './PauseOverlay';
import { RoundResultsScreen } from './results/RoundResultsScreen';
import { TournamentResultsScreen } from './results/TournamentResultsScreen';
import { usePartyConnection } from './usePartyConnection';
import { usePauseRequest } from './usePauseControls';

// The 3D game core is ~1.9 MB; only download it when a round actually starts.
const GameView = lazy(() => import('../../game').then((module) => ({ default: module.GameView })));

/** Phases during which the three.js canvas is mounted. */
export function isGamePhase(phase: PartySnapshot['phase']): boolean {
  return phase === 'loading' || phase === 'countdown' || phase === 'playing';
}

function GameStage({ snapshot }: { snapshot: PartySnapshot }) {
  const requestPause = usePauseRequest();
  const { pause, phase } = snapshot;
  const inputEnabled = phase === 'playing' && !pause.paused && pause.resumeCountdown <= 0;
  return (
    <Box position="fixed" inset="0" bg="#0b2a1a">
      <Suspense fallback={null}>
        <GameView onPause={requestPause} inputEnabled={inputEnabled} />
      </Suspense>
      {phase === 'loading' ? null : <GameHud snapshot={snapshot} />}
      {phase === 'loading' ? <LoadingOverlay snapshot={snapshot} /> : <CountdownOverlay snapshot={snapshot} />}
    </Box>
  );
}

function PhaseScreen({ snapshot }: { snapshot: PartySnapshot }) {
  if (isGamePhase(snapshot.phase)) return <GameStage snapshot={snapshot} />;
  if (snapshot.phase === 'round_results') return <RoundResultsScreen />;
  if (snapshot.phase === 'tournament_results') return <TournamentResultsScreen />;
  return <LobbyView />;
}

/** Container for `/party/:roomId`: connects, then renders by server phase. */
export function PartyPage() {
  const { roomId = '' } = useParams();
  const navigate = useNavigate();
  const { leaveParty } = usePartyActions();
  const settings = useSettings();
  const snapshot = usePartySnapshot();
  const { state, retry } = usePartyConnection(roomId);

  useEffect(() => {
    if (state === 'failed') navigate('/', { replace: true });
  }, [state, navigate]);

  if (snapshot.endedReason) {
    return (
      <>
        <FullScreenMessage title="🎄 Christmas Party" />
        <PartyEndedDialog open reason={snapshot.endedReason} onHome={() => void leaveParty()} />
      </>
    );
  }

  if (state === 'needs-name') {
    return (
      <>
        <FullScreenMessage title="🎄 Christmas Party" description="Almost there!" />
        <NameDialog
          open
          initialName={settings.playerName}
          onSubmit={(name) => {
            settingsStore.update({ playerName: name });
            retry();
          }}
          onCancel={() => navigate('/', { replace: true })}
        />
      </>
    );
  }

  if (state !== 'ready' || !snapshot.self) {
    return <FullScreenMessage loading title="Joining the party…" description="Hang on, putting on the tinsel!" />;
  }

  return (
    <>
      <PhaseScreen snapshot={snapshot} />
      <PauseOverlay />
    </>
  );
}
