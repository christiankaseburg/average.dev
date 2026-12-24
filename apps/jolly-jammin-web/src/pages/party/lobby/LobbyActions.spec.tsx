import { fireEvent, screen } from '@testing-library/react';
import { makePlayer, renderWithChakra } from '../../../test/testUtils';
import { LobbyActions, type LobbyActionsProps } from './LobbyActions';

function setup(overrides: Partial<LobbyActionsProps> = {}) {
  const props: LobbyActionsProps = {
    self: makePlayer({ characterId: 'santa', isLeader: true }),
    isLeader: true,
    startBlockReason: null,
    onToggleReady: vi.fn(),
    onStart: vi.fn(),
    onLeave: vi.fn(),
    onDisband: vi.fn(),
    ...overrides,
  };
  renderWithChakra(<LobbyActions {...props} />);
  return props;
}

describe('LobbyActions', () => {
  it('disables Ready until a character is chosen', () => {
    setup({ self: makePlayer({ characterId: '' }), isLeader: false });
    expect(screen.getByRole('button', { name: /Ready up/ })).toBeDisabled();
    expect(screen.getByText('Pick a character to get ready!')).toBeInTheDocument();
  });

  it('toggles ready', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: /Ready up/ }));
    expect(props.onToggleReady).toHaveBeenCalled();
  });

  it('shows Start only to the leader and explains why it is disabled', () => {
    setup({ startBlockReason: 'Bob needs to pick a character.' });
    expect(screen.getByRole('button', { name: /Start/ })).toBeDisabled();
    expect(screen.getByText('Bob needs to pick a character.')).toBeInTheDocument();
  });

  it('enables Start when nothing blocks it', () => {
    const props = setup();
    const start = screen.getByRole('button', { name: /Start/ });
    expect(start).toBeEnabled();
    fireEvent.click(start);
    expect(props.onStart).toHaveBeenCalled();
  });

  it('members get Leave instead of Disband/Start', () => {
    const props = setup({ isLeader: false, self: makePlayer({ characterId: 'santa' }) });
    expect(screen.queryByRole('button', { name: /Start/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Leave party' }));
    expect(props.onLeave).toHaveBeenCalled();
    expect(props.onDisband).not.toHaveBeenCalled();
  });

  it('leaders get Disband', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Disband party' }));
    expect(props.onDisband).toHaveBeenCalled();
  });
});
