import { act, fireEvent, screen } from '@testing-library/react';
import { createTestActions, createTestStore, makePlayer, makeSnapshot, renderWithProviders } from '../../../test/testUtils';
import { toaster } from '../../../ui/toaster';
import { LobbyView } from './LobbyView';

const basePlayers = [
  makePlayer({ sessionId: 'me', name: 'Me', characterId: 'santa', isLeader: true, isReady: true }),
  makePlayer({ sessionId: 'sam', name: 'Sam', characterId: 'snowman', joinOrder: 1 }),
  makePlayer({ sessionId: 'bob', name: 'Bob', characterId: 'gingerbread', connected: false, connectionHealth: 'reconnecting', joinOrder: 2 }),
];

function renderLobby(players = basePlayers, selfSessionId = 'me') {
  const store = createTestStore(
    makeSnapshot({ selfSessionId, roomId: 'room1', lobbyName: 'Cozy Lobby', players }),
  );
  const actions = createTestActions();
  const view = renderWithProviders(<LobbyView />, { store, actions, route: '/party/room1' });
  return { ...view, store, actions };
}

describe('LobbyView', () => {
  it('renders the seasonal badge outside the header', () => {
    renderLobby();
    const badge = screen.getByTestId('seasonal-date-badge');
    const header = screen.getByRole('banner');
    expect(badge).toBeInTheDocument();
    expect(header.contains(badge)).toBe(false);
  });

  it('opens a confirmation dialog before kicking a player', async () => {
    const { store } = renderLobby();
    fireEvent.click(screen.getByRole('button', { name: 'Kick Bob' }));
    expect(store.kickPlayer).not.toHaveBeenCalled();

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Kick Bob?');
    fireEvent.click(screen.getByRole('button', { name: 'Kick' }));
    expect(store.kickPlayer).toHaveBeenCalledWith('bob');
  });

  it('opens a confirmation dialog before transferring leadership', async () => {
    const { store } = renderLobby();
    fireEvent.click(screen.getByRole('button', { name: 'Make Sam leader' }));
    expect(store.transferLeader).not.toHaveBeenCalled();

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Make Sam leader?');
    fireEvent.click(screen.getByRole('button', { name: 'Make leader' }));
    expect(store.transferLeader).toHaveBeenCalledWith('sam');
  });

  it('opens the leave confirmation dialog when clicking the Jolly Jammin logo', async () => {
    const { actions } = renderLobby();
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    expect(actions.leaveParty).not.toHaveBeenCalled();

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Leave the party?');
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(actions.leaveParty).toHaveBeenCalled();
  });

  it('shows a toast when leadership changes', () => {
    const spy = vi.spyOn(toaster, 'create').mockImplementation(() => '');
    try {
      const { store } = renderLobby(basePlayers, 'sam');
      expect(spy).not.toHaveBeenCalled();

      act(() => {
        store.setSnapshot(
          makeSnapshot({
            selfSessionId: 'sam',
            roomId: 'room1',
            lobbyName: 'Cozy Lobby',
            players: basePlayers.map((p) => ({ ...p, isLeader: p.sessionId === 'sam' })),
          }),
        );
      });
      expect(spy).toHaveBeenCalledWith({
        description: 'You are now the party leader!',
        type: 'success',
      });

      act(() => {
        store.setSnapshot(
          makeSnapshot({
            selfSessionId: 'sam',
            roomId: 'room1',
            lobbyName: 'Cozy Lobby',
            players: basePlayers.map((p) => ({ ...p, isLeader: p.sessionId === 'me' })),
          }),
        );
      });
      expect(spy).toHaveBeenCalledWith({
        description: 'Me is now the party leader.',
        type: 'info',
      });
    } finally {
      spy.mockRestore();
    }
  });
});
