import { screen } from '@testing-library/react';
import { makePlayer, makeSnapshot, renderWithChakra } from '../../../test/testUtils';
import { CandyCaneDashHud, sortByProgress } from './CandyCaneDashHud';
import { CountdownOverlay, getCountdownLabel } from './CountdownOverlay';
import { FrostyTilesHud, getPlayersLeft } from './FrostyTilesHud';
import { GameHud } from './GameHud';
import { formatTime } from './hudUtils';
import { LoadingOverlay } from './LoadingOverlay';
import { RoundInfoCard, formatRoundLabel } from './RoundInfoCard';

const players = [
  makePlayer({ sessionId: 's1', name: 'Ann', progress: 0.2, active: true, joinOrder: 0 }),
  makePlayer({ sessionId: 's2', name: 'Bob', progress: 0.9, active: false, joinOrder: 1 }),
  makePlayer({ sessionId: 's3', name: 'Cy', progress: 0.5, active: true, joinOrder: 2 }),
];

describe('hud utils', () => {
  it('formats time', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(75)).toBe('1:15');
    expect(formatTime(-3)).toBe('0:00');
  });

  it('formats round labels', () => {
    expect(formatRoundLabel(0, 2)).toBe('Round 1/2');
  });
});

describe('getCountdownLabel', () => {
  it('shows numbers during countdown, GO at the start of play, nothing later', () => {
    expect(getCountdownLabel({ phase: 'countdown', phaseSeconds: 3, roundSeconds: 0 })).toEqual({ kind: 'number', value: 3 });
    expect(getCountdownLabel({ phase: 'countdown', phaseSeconds: 0, roundSeconds: 0 })).toBeNull();
    expect(getCountdownLabel({ phase: 'playing', phaseSeconds: 0, roundSeconds: 0 })).toEqual({ kind: 'go' });
    expect(getCountdownLabel({ phase: 'playing', phaseSeconds: 0, roundSeconds: 5 })).toBeNull();
  });
});

describe('CountdownOverlay', () => {
  it('renders the number and the how-to-play hint', () => {
    const snap = makeSnapshot({ phase: 'countdown', phaseSeconds: 2, currentMinigameId: 'frosty_tiles', players });
    renderWithChakra(<CountdownOverlay snapshot={snap} />);
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText(/Tiles shake, then fall/)).toBeInTheDocument();
  });

  it('renders GO!', () => {
    const snap = makeSnapshot({ phase: 'playing', roundSeconds: 0, currentMinigameId: 'frosty_tiles', players });
    renderWithChakra(<CountdownOverlay snapshot={snap} />);
    expect(screen.getByText('GO!')).toBeInTheDocument();
  });
});

describe('LoadingOverlay', () => {
  it('shows the minigame name and how to play', () => {
    const snap = makeSnapshot({ phase: 'loading', currentMinigameId: 'candy_cane_dash', players, modeKind: 'tournament', roundCount: 2 });
    renderWithChakra(<LoadingOverlay snapshot={snap} />);
    expect(screen.getByRole('heading', { name: 'Candy Cane Dash' })).toBeInTheDocument();
    expect(screen.getByText(/Race to the finish/)).toBeInTheDocument();
    expect(screen.getByText('🏆 Round 1 of 2')).toBeInTheDocument();
  });
});

describe('Frosty Tiles HUD', () => {
  it('counts active players and shows the timer', () => {
    const snap = makeSnapshot({ phase: 'playing', currentMinigameId: 'frosty_tiles', players, roundSeconds: 65 });
    expect(getPlayersLeft(snap)).toBe(2);
    renderWithChakra(<FrostyTilesHud snapshot={snap} />);
    expect(screen.getByText(/Players left: 2/)).toBeInTheDocument();
    expect(screen.getByText(/1:05/)).toBeInTheDocument();
  });
});

describe('Candy Cane Dash HUD', () => {
  it('sorts progress bars by progress', () => {
    expect(sortByProgress(players).map((p) => p.name)).toEqual(['Bob', 'Cy', 'Ann']);
    const snap = makeSnapshot({ phase: 'playing', currentMinigameId: 'candy_cane_dash', players, roundSeconds: 7 });
    renderWithChakra(<CandyCaneDashHud snapshot={snap} />);
    const rows = screen.getAllByTestId('progress-row');
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining('Bob'), expect.stringContaining('Cy'), expect.stringContaining('Ann')]);
    expect(screen.getByText(/0:07/)).toBeInTheDocument();
  });
});

describe('RoundInfoCard / GameHud', () => {
  it('shows round and scores in a tournament only', () => {
    const tournament = makeSnapshot({ modeKind: 'tournament', roundIndex: 0, roundCount: 2, players, scores: { s1: 4, s2: 7 } });
    const { unmount } = renderWithChakra(<RoundInfoCard snapshot={tournament} />);
    expect(screen.getByText(/Round 1\/2/)).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    unmount();
    const { container } = renderWithChakra(<RoundInfoCard snapshot={{ ...tournament, modeKind: 'single' }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('picks the HUD for the current minigame', () => {
    const snap = makeSnapshot({ phase: 'playing', currentMinigameId: 'frosty_tiles', modeKind: 'single', players });
    renderWithChakra(<GameHud snapshot={snap} />);
    expect(screen.getByText(/Players left/)).toBeInTheDocument();
  });
});
