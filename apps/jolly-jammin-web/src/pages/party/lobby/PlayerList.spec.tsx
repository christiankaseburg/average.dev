import { fireEvent, screen } from '@testing-library/react';
import { makePlayer, renderWithChakra } from '../../../test/testUtils';
import { PlayerList } from './PlayerList';

const players = [
  makePlayer({ sessionId: 'me', name: 'Me', isLeader: true, characterId: 'santa', isReady: true, connectionHealth: 'healthy' }),
  makePlayer({ sessionId: 'sam', name: 'Sam', characterId: 'gingerbread', connectionHealth: 'slow', joinOrder: 1 }),
  makePlayer({ sessionId: 'bob', name: 'Bob', characterId: 'snowman', connected: false, connectionHealth: 'reconnecting', joinOrder: 2 }),
];

describe('PlayerList', () => {
  it('shows green, yellow, and red connection dots without verbose offline badges', () => {
    renderWithChakra(<PlayerList players={players} selfSessionId="me" isLeader onKick={() => undefined} />);
    expect(screen.getByText('Me (you)')).toBeInTheDocument();
    expect(screen.getByText('Sam')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByLabelText('Party leader')).toBeInTheDocument();
    expect(screen.queryByText('Offline')).not.toBeInTheDocument();

    const dots = screen.getAllByTestId('connection-dot');
    expect(dots.map((d) => d.getAttribute('data-health'))).toEqual(['healthy', 'slow', 'reconnecting']);
    expect(screen.getByLabelText('Healthy connection')).toBeInTheDocument();
    expect(screen.getByLabelText('Slow connection')).toBeInTheDocument();
    expect(screen.getByLabelText('Connection lost — reconnecting')).toBeInTheDocument();
    expect(screen.getAllByText('Waiting for a friend…')).toHaveLength(1);
  });

  it('shows the kick button only to the leader, and only for other players', () => {
    const onKick = vi.fn();
    const { unmount } = renderWithChakra(
      <PlayerList players={players} selfSessionId="me" isLeader onKick={onKick} />,
    );
    expect(screen.queryByRole('button', { name: 'Kick Me' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kick Bob' }));
    expect(onKick).toHaveBeenCalledWith('bob');
    unmount();

    renderWithChakra(<PlayerList players={players} selfSessionId="bob" isLeader={false} onKick={onKick} />);
    expect(screen.queryByRole('button', { name: /Kick/ })).not.toBeInTheDocument();
  });

  it('shows the make leader button only to the leader, and only for other connected players', () => {
    const onTransferLeader = vi.fn();
    const { unmount } = renderWithChakra(
      <PlayerList
        players={players}
        selfSessionId="me"
        isLeader
        onKick={() => undefined}
        onTransferLeader={onTransferLeader}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Make Me leader' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make Bob leader' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Make Sam leader' }));
    expect(onTransferLeader).toHaveBeenCalledWith('sam');
    unmount();

    renderWithChakra(
      <PlayerList
        players={players}
        selfSessionId="sam"
        isLeader={false}
        onKick={() => undefined}
        onTransferLeader={onTransferLeader}
      />,
    );
    expect(screen.queryByRole('button', { name: /Make .* leader/ })).not.toBeInTheDocument();
  });
});
