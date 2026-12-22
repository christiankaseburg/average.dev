import { fireEvent, screen } from '@testing-library/react';
import { makePlayer, makeSnapshot, createTestStore, renderWithChakra, renderWithProviders } from '../../../test/testUtils';
import { RoundResults } from './RoundResults';
import { RoundResultsScreen, getRoundFooter } from './RoundResultsScreen';
import { TournamentResults, podiumHeight } from './TournamentResults';
import { TournamentResultsScreen } from './TournamentResultsScreen';
import { computeStandings } from './standings';

const players = [
  makePlayer({ sessionId: 'a', name: 'Ann', characterId: 'santa', joinOrder: 0 }),
  makePlayer({ sessionId: 'b', name: 'Bob', characterId: 'snowman', joinOrder: 1 }),
  makePlayer({ sessionId: 'c', name: 'Cy', characterId: 'grumpy', joinOrder: 2 }),
];

describe('RoundResults', () => {
  it('lists placements with points and totals', () => {
    renderWithChakra(
      <RoundResults
        rows={[
          { sessionId: 'b', name: 'Bob', characterId: 'snowman', placement: 1, points: 4, total: 6 },
          { sessionId: 'a', name: 'Ann', characterId: 'santa', placement: 2, points: 3, total: 3 },
        ]}
        selfSessionId="a"
        minigameName="Frosty Tiles"
        showTotals
        footer="Next game in 5s…"
      />,
    );
    expect(screen.getByText('+4')).toBeInTheDocument();
    expect(screen.getByText('Total 6')).toBeInTheDocument();
    expect(screen.getByText('Ann (you)')).toBeInTheDocument();
    expect(screen.getByText('Next game in 5s…')).toBeInTheDocument();
  });

  it('hides totals outside tournaments', () => {
    renderWithChakra(
      <RoundResults
        rows={[{ sessionId: 'b', name: 'Bob', characterId: 'snowman', placement: 1, points: 4, total: 4 }]}
        selfSessionId="a"
        minigameName="Frosty Tiles"
        showTotals={false}
        footer="Back"
      />,
    );
    expect(screen.queryByText(/Total/)).not.toBeInTheDocument();
  });

  it('container builds rows from the snapshot', () => {
    const store = createTestStore(
      makeSnapshot({
        selfSessionId: 'a',
        phase: 'round_results',
        players,
        modeKind: 'tournament',
        roundIndex: 0,
        roundCount: 2,
        currentMinigameId: 'frosty_tiles',
        phaseSeconds: 5,
        scores: { a: 3, b: 4 },
        lastPlacements: [
          { sessionId: 'a', placement: 2, points: 3 },
          { sessionId: 'b', placement: 1, points: 4 },
        ],
      }),
    );
    renderWithProviders(<RoundResultsScreen />, { store });
    expect(screen.getByText('Next game in 5s…')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('footer text depends on the mode and round', () => {
    expect(getRoundFooter('single', true, 4)).toMatch(/lobby/);
    expect(getRoundFooter('tournament', true, 4)).toMatch(/Final results/);
    expect(getRoundFooter('tournament', false, 4)).toMatch(/Next game/);
  });
});

describe('TournamentResults', () => {
  const standings = computeStandings(players, { a: 3, b: 8, c: 5 });

  it('shows the winner highlighted and a podium for everyone', () => {
    renderWithChakra(
      <TournamentResults standings={standings} selfSessionId="a" isLeader={false} secondsLeft={9} onReturnToLobby={() => undefined} />,
    );
    expect(screen.getByText('🎉 Bob wins!')).toBeInTheDocument();
    expect(screen.getByTestId('podium-1')).toHaveAttribute('data-winner', 'true');
    expect(screen.getByTestId('podium-2')).toHaveAttribute('data-winner', 'false');
    expect(screen.getByTestId('podium-3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back to lobby/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('9s');
  });

  it('handles ties with a shared win', () => {
    renderWithChakra(
      <TournamentResults
        standings={computeStandings(players, { a: 5, b: 5, c: 1 })}
        selfSessionId="a"
        isLeader={false}
        secondsLeft={3}
        onReturnToLobby={() => undefined}
      />,
    );
    expect(screen.getByText('🎉 Ann & Bob win!')).toBeInTheDocument();
  });

  it('lets the leader return to the lobby', () => {
    const onReturn = vi.fn();
    renderWithChakra(
      <TournamentResults standings={standings} selfSessionId="a" isLeader secondsLeft={9} onReturnToLobby={onReturn} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Back to lobby/ }));
    expect(onReturn).toHaveBeenCalled();
  });

  it('container wires the leader button to the store', () => {
    const store = createTestStore(
      makeSnapshot({
        selfSessionId: 'a',
        phase: 'tournament_results',
        players: players.map((p) => (p.sessionId === 'a' ? { ...p, isLeader: true } : p)),
        scores: { a: 3, b: 8, c: 5 },
        phaseSeconds: 10,
      }),
    );
    renderWithProviders(<TournamentResultsScreen />, { store });
    fireEvent.click(screen.getByRole('button', { name: /Back to lobby/ }));
    expect(store.returnToLobby).toHaveBeenCalled();
  });

  it('podium heights decrease with rank', () => {
    expect(podiumHeight(1)).toBeGreaterThan(podiumHeight(2));
    expect(podiumHeight(4)).toBeGreaterThanOrEqual(70);
  });
});
