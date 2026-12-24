import type { LobbySummary } from '@average.dev/jolly-jammin-shared';
import { fireEvent, screen } from '@testing-library/react';
import { SEASON_IDS } from '../../season/season';
import { renderWithChakra } from '../../test/testUtils';
import { LobbyListCard } from './LobbyListCard';

const openLobby: LobbySummary = {
  roomId: 'r1',
  lobbyName: "Alice's Party",
  leaderName: 'Alice',
  phase: 'lobby',
  playerCount: 3,
  maxPlayers: 4,
  createdAt: 0,
};

const fullLobby: LobbySummary = {
  roomId: 'r2',
  lobbyName: "Bob's Party",
  leaderName: 'Bob',
  phase: 'lobby',
  playerCount: 4,
  maxPlayers: 4,
  createdAt: 1,
};

const playingLobby: LobbySummary = {
  roomId: 'r3',
  lobbyName: "Cara's Party",
  leaderName: 'Cara',
  phase: 'playing',
  playerCount: 2,
  maxPlayers: 4,
  createdAt: 2,
};

describe('LobbyListCard', () => {
  it('renders the flattened ACTIVE PARTIES header with open lobby count and no nested Open parties heading', () => {
    renderWithChakra(
      <LobbyListCard
        state={{ status: 'ready', lobbies: [openLobby] }}
        joiningId={null}
        onJoin={() => undefined}
      />,
    );
    expect(screen.getByRole('heading', { name: 'ACTIVE PARTIES' })).toBeInTheDocument();
    expect(screen.getByText('1 OPEN LOBBY')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Open parties' })).not.toBeInTheDocument();
  });

  it('pluralises open lobby count and renders host, player count, slot dots, and button states', () => {
    const secondOpen: LobbySummary = {
      ...openLobby,
      roomId: 'r4',
      lobbyName: "Dana's Party",
      leaderName: 'Dana',
      playerCount: 1,
    };
    const onJoin = vi.fn();
    renderWithChakra(
      <LobbyListCard
        state={{ status: 'ready', lobbies: [openLobby, secondOpen, fullLobby, playingLobby] }}
        joiningId={null}
        onJoin={onJoin}
      />,
    );
    expect(screen.getByText('2 OPEN LOBBIES')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('3/4 PLAYERS')).toBeInTheDocument();

    const dots = screen.getAllByTestId('player-slot-dot');
    expect(dots).toHaveLength(16);
    expect(dots.slice(0, 4).map((d) => d.getAttribute('data-filled'))).toEqual([
      'true',
      'true',
      'true',
      'false',
    ]);

    const joinOpen = screen.getByRole('button', { name: "Join Alice's Party" });
    expect(joinOpen).toBeEnabled();
    expect(joinOpen).toHaveTextContent('JOIN PARTY');
    fireEvent.click(joinOpen);
    expect(onJoin).toHaveBeenCalledWith('r1');

    const joinFull = screen.getByRole('button', { name: "Join Bob's Party" });
    expect(joinFull).toBeDisabled();
    expect(joinFull).toHaveTextContent('FULL');

    const joinPlaying = screen.getByRole('button', { name: "Join Cara's Party" });
    expect(joinPlaying).toBeDisabled();
    expect(joinPlaying).toHaveTextContent('IN GAME');
  });

  it('applies seasonal theme attributes for all four seasons', () => {
    for (const season of SEASON_IDS) {
      const { unmount } = renderWithChakra(
        <LobbyListCard
          state={{ status: 'ready', lobbies: [openLobby] }}
          joiningId={null}
          season={season}
          onJoin={() => undefined}
        />,
      );
      expect(screen.getByTestId('lobby-list-card')).toHaveAttribute('data-season', season);
      unmount();
    }
  });

  it('calls onRefresh when clicking Refresh parties', () => {
    const onRefresh = vi.fn();
    renderWithChakra(
      <LobbyListCard
        state={{ status: 'ready', lobbies: [] }}
        joiningId={null}
        onRefresh={onRefresh}
        onJoin={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh parties' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
