import { ChakraProvider } from '@chakra-ui/react';
import { screen } from '@testing-library/react';
import { makePlayer, makeSnapshot, renderWithChakra } from '../../../test/testUtils';
import { system } from '../../../theme';
import { FeastSquareHud, sortFeastLeaderboard } from './FeastSquareHud';
import { GameHud } from './GameHud';

const players = [
  makePlayer({
    sessionId: 's1',
    name: 'Sam',
    characterId: 'santa',
    active: true,
    joinOrder: 0,
    feast: { score: 12, tier: 2, dashLeft: 0, dashCooldownLeft: 0, buffLeft: 0 },
  }),
  makePlayer({
    sessionId: 's2',
    name: 'Gia',
    characterId: 'gingerbread',
    active: true,
    joinOrder: 1,
    feast: { score: 30, tier: 3, dashLeft: 0, dashCooldownLeft: 1.2, buffLeft: 2.5 },
  }),
  makePlayer({
    sessionId: 's3',
    name: 'Fros',
    characterId: 'snowman',
    active: false,
    joinOrder: 2,
    feast: { score: 50, tier: 3, dashLeft: 0, dashCooldownLeft: 0, buffLeft: 0 },
  }),
];

describe('FeastSquareHud', () => {
  it('ranks active players by Feast Score above eliminated players', () => {
    const ordered = sortFeastLeaderboard(players);
    expect(ordered.map((p) => p.name)).toEqual(['Gia', 'Sam', 'Fros']);
  });

  it('shows scoreboard, coin pill, countdown timer, size/tier, dash status, and active star buff', () => {
    const snap = makeSnapshot({
      phase: 'playing',
      currentMinigameId: 'feast_square',
      selfSessionId: 's2',
      players,
      roundSeconds: 20,
    });
    renderWithChakra(<GameHud snapshot={snap} />);
    expect(screen.getByTestId('feast-scoreboard')).toBeInTheDocument();
    expect(screen.getByText('Most Points')).toBeInTheDocument();
    expect(screen.queryByText('Biggest Feast')).not.toBeInTheDocument();
    expect(screen.getByTestId('feast-players-left')).toHaveTextContent('2 left');
    expect(screen.getByTestId('feast-coin-pill')).toHaveTextContent('30 pts');
    const rows = screen.getAllByTestId('feast-leaderboard-row');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Gia'),
      expect.stringContaining('Sam'),
      expect.stringContaining('Eaten'),
    ]);
    expect(screen.getByText(/1:10/)).toBeInTheDocument();
    expect(screen.getByText(/Tier 3\/4/)).toBeInTheDocument();
    expect(screen.getByText(/Dash 1\.2s/)).toBeInTheDocument();
    expect(screen.getByText(/Star 2\.5s/)).toBeInTheDocument();
  });

  it('spawns a floating coin popup only when the local player gains points', () => {
    const initial = makeSnapshot({
      phase: 'playing',
      currentMinigameId: 'feast_square',
      selfSessionId: 's2',
      players,
      roundSeconds: 10,
    });
    const { rerender } = renderWithChakra(<FeastSquareHud snapshot={initial} />);
    expect(screen.queryByTestId('feast-coin-popup')).not.toBeInTheDocument();

    // Remote player gains points: no popup for local user.
    const remoteGain = makeSnapshot({
      phase: 'playing',
      currentMinigameId: 'feast_square',
      selfSessionId: 's2',
      players: players.map((p) =>
        p.sessionId === 's1'
          ? { ...p, feast: { score: 25, tier: 3, dashLeft: 0, dashCooldownLeft: 0, buffLeft: 0 } }
          : p,
      ),
      roundSeconds: 11,
    });
    rerender(
      <ChakraProvider value={system}>
        <FeastSquareHud snapshot={remoteGain} />
      </ChakraProvider>,
    );
    expect(screen.queryByTestId('feast-coin-popup')).not.toBeInTheDocument();

    // Local player gains +5 points: popup appears.
    const localGain = makeSnapshot({
      phase: 'playing',
      currentMinigameId: 'feast_square',
      selfSessionId: 's2',
      players: remoteGain.players.map((p) =>
        p.sessionId === 's2'
          ? { ...p, feast: { score: 35, tier: 3, dashLeft: 0, dashCooldownLeft: 0, buffLeft: 0 } }
          : p,
      ),
      roundSeconds: 12,
    });
    rerender(
      <ChakraProvider value={system}>
        <FeastSquareHud snapshot={localGain} />
      </ChakraProvider>,
    );
    expect(screen.getByTestId('feast-coin-popup')).toHaveTextContent('+5');
    expect(screen.getByTestId('feast-coin-popup').querySelector('svg')).toBeNull();
  });

  it('shows spectating pill when local player has been eaten', () => {
    const snap = makeSnapshot({
      phase: 'playing',
      currentMinigameId: 'feast_square',
      selfSessionId: 's3',
      players,
      roundSeconds: 10,
    });
    renderWithChakra(<FeastSquareHud snapshot={snap} />);
    expect(screen.getByText(/Spectating/)).toBeInTheDocument();
  });
});
