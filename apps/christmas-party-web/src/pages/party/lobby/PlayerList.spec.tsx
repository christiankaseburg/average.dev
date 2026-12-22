import { fireEvent, screen } from '@testing-library/react';
import { makePlayer, renderWithChakra } from '../../../test/testUtils';
import { PlayerList } from './PlayerList';

const players = [
  makePlayer({ sessionId: 'me', name: 'Me', isLeader: true, characterId: 'santa', isReady: true }),
  makePlayer({ sessionId: 'bob', name: 'Bob', characterId: 'snowman', connected: false, joinOrder: 1 }),
];

describe('PlayerList', () => {
  it('shows names, characters, ready state, leader and offline badges', () => {
    renderWithChakra(<PlayerList players={players} selfSessionId="me" isLeader onKick={() => undefined} />);
    expect(screen.getByText('Me (you)')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByLabelText('Party leader')).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ready' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Not ready' })).toBeInTheDocument();
    expect(screen.getAllByText('Waiting for a friend…')).toHaveLength(2);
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
});
