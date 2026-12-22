import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import {
  createTestActions,
  createTestStore,
  makePlayer,
  makeSnapshot,
  renderWithProviders,
} from '../../test/testUtils';
import { PartyPage, isGamePhase } from './PartyPage';

vi.mock('../../game', () => ({
  GameView: (props: { inputEnabled: boolean }) => (
    <div data-testid="game-view" data-input={String(props.inputEnabled)} />
  ),
}));

const players = [
  makePlayer({ sessionId: 'me', name: 'Me', characterId: 'santa', isLeader: true }),
  makePlayer({ sessionId: 'bob', name: 'Bob', joinOrder: 1 }),
];

function renderPage(snapshotOverrides = {}, actions = createTestActions()) {
  const store = createTestStore(
    makeSnapshot({ selfSessionId: 'me', roomId: 'room1', lobbyName: 'Fun', players, ...snapshotOverrides }),
  );
  const view = renderWithProviders(
    <Routes>
      <Route path="/party/:roomId" element={<PartyPage />} />
      <Route path="/" element={<div>home</div>} />
    </Routes>,
    { store, actions, route: '/party/room1' },
  );
  return { ...view, store, actions };
}

describe('PartyPage', () => {
  it('classifies game phases', () => {
    expect(isGamePhase('loading')).toBe(true);
    expect(isGamePhase('playing')).toBe(true);
    expect(isGamePhase('lobby')).toBe(false);
    expect(isGamePhase('round_results')).toBe(false);
  });

  it('renders the lobby', async () => {
    renderPage();
    expect(await screen.findByText('🎄 Fun')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'The Grinch' })).toBeInTheDocument();
  });

  it('renders the game view with HUD while playing', async () => {
    renderPage({ phase: 'playing', currentMinigameId: 'frosty_tiles', roundSeconds: 5 });
    expect(await screen.findByTestId('game-view')).toHaveAttribute('data-input', 'true');
    expect(screen.getByText(/Players left/)).toBeInTheDocument();
  });

  it('disables game input while paused', async () => {
    renderPage({
      phase: 'playing',
      currentMinigameId: 'frosty_tiles',
      roundSeconds: 5,
      pause: { paused: true, pausedBySessionId: 'bob', pausedByName: 'Bob', secondsRemaining: 30, resumeCountdown: 0 },
    });
    expect(await screen.findByTestId('game-view')).toHaveAttribute('data-input', 'false');
    expect(screen.getByText(/Paused by Bob/)).toBeInTheDocument();
  });

  it('shows the loading overlay during loading', async () => {
    renderPage({ phase: 'loading', currentMinigameId: 'candy_cane_dash' });
    expect(await screen.findByRole('status', { name: 'Loading the next game' })).toBeInTheDocument();
  });

  it('renders results phases', async () => {
    const { unmount } = renderPage({ phase: 'round_results', lastPlacements: [] });
    expect(await screen.findByText('🏁 Round over!')).toBeInTheDocument();
    unmount();
    renderPage({ phase: 'tournament_results', scores: { me: 4, bob: 2 } });
    expect(await screen.findByText('🎉 Me wins!')).toBeInTheDocument();
  });

  it('shows a friendly modal when the party ended and goes home', async () => {
    const { actions } = renderPage({ endedReason: 'The party leader disbanded the party.', status: 'disconnected' });
    expect(await screen.findByText('The party leader disbanded the party.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to home/ }));
    expect(actions.leaveParty).toHaveBeenCalled();
  });

  it('asks for a name when needed', async () => {
    const actions = createTestActions({ connectToParty: vi.fn(async () => 'needs-name' as const) });
    renderPage({}, actions);
    expect(await screen.findByLabelText('Player name')).toBeInTheDocument();
  });

  it('goes home when connecting fails', async () => {
    const actions = createTestActions({ connectToParty: vi.fn(async () => 'failed' as const) });
    renderPage({}, actions);
    await waitFor(() => expect(screen.getByText('home')).toBeInTheDocument());
  });
});
