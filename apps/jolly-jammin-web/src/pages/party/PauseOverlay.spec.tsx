import { act, fireEvent, screen, within } from '@testing-library/react';
import { settingsStore } from '../../settings/settingsStore';
import {
  createTestStore,
  makePlayer,
  makeSnapshot,
  renderWithChakra,
  renderWithProviders,
} from '../../test/testUtils';
import { PauseOverlay, PauseOverlayView, type PauseOverlayViewProps } from './PauseOverlay';

const pause = {
  paused: true,
  pausedBySessionId: 'bob',
  pausedByName: 'Bob',
  secondsRemaining: 42,
  resumeCountdown: 0,
};

function setupView(overrides: Partial<PauseOverlayViewProps> = {}) {
  const props: PauseOverlayViewProps = {
    pause,
    isPauser: false,
    isLeader: false,
    onResume: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenControls: vi.fn(),
    onLeave: vi.fn(),
    onEndGame: vi.fn(),
    ...overrides,
  };
  renderWithChakra(<PauseOverlayView {...props} />);
  return props;
}

describe('PauseOverlayView', () => {
  it('shows who paused and the auto-resume countdown', () => {
    setupView();
    expect(screen.getByText(/Paused by Bob/)).toBeInTheDocument();
    expect(screen.getByText(/Auto-resumes in 42s/)).toBeInTheDocument();
  });

  it('gives plain members only Settings, Controls and Leave', () => {
    setupView();
    expect(screen.getByRole('button', { name: /Settings/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Controls/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Leave Party/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Resume/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /End Game/ })).not.toBeInTheDocument();
  });

  it('gives a non-leader pauser Resume and a disabled End Game with a hint', () => {
    const props = setupView({ isPauser: true });
    fireEvent.click(screen.getByRole('button', { name: /Resume/ }));
    expect(props.onResume).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /End Game/ })).toBeDisabled();
    expect(screen.getByText('Only the party leader can end the game')).toBeInTheDocument();
  });

  it('gives the leader Resume and an enabled End Game even if someone else paused', () => {
    const props = setupView({ isLeader: true });
    expect(screen.getByRole('button', { name: /Resume/ })).toBeEnabled();
    const end = screen.getByRole('button', { name: /End Game/ });
    expect(end).toBeEnabled();
    fireEvent.click(end);
    expect(props.onEndGame).toHaveBeenCalled();
    expect(screen.queryByText('Only the party leader can end the game')).not.toBeInTheDocument();
  });

  it('shows a big 3-2-1 while resuming', () => {
    setupView({ pause: { ...pause, resumeCountdown: 2 } });
    expect(screen.getByText('Get ready!')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Resume/ })).not.toBeInTheDocument();
  });

  it('applies the active season theme to the pause card', () => {
    const previous = settingsStore.get().seasonPreview;
    try {
      settingsStore.update({ seasonPreview: 'fall' });
      setupView();
      const card = screen.getByRole('dialog').querySelector('[data-season="fall"]');
      expect(card).toBeInTheDocument();
    } finally {
      settingsStore.update({ seasonPreview: previous });
    }
  });
});

describe('PauseOverlay (container)', () => {
  const players = [
    makePlayer({ sessionId: 'me', name: 'Me', isLeader: false }),
    makePlayer({ sessionId: 'bob', name: 'Bob', isLeader: true, joinOrder: 1 }),
  ];

  it('renders nothing when not paused', () => {
    const store = createTestStore(makeSnapshot({ selfSessionId: 'me', players, phase: 'playing' }));
    const { container } = renderWithProviders(<PauseOverlay />, { store });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('pauses on Esc during play, but not while typing or in the lobby', () => {
    const store = createTestStore(makeSnapshot({ selfSessionId: 'me', players, phase: 'playing' }));
    renderWithProviders(<PauseOverlay />, { store });
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(store.pauseGame).not.toHaveBeenCalled();
    input.remove();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(store.pauseGame).toHaveBeenCalledTimes(1);

    act(() => store.setSnapshot(makeSnapshot({ selfSessionId: 'me', players, phase: 'lobby' })));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(store.pauseGame).toHaveBeenCalledTimes(1);
  });

  it('shows the overlay to everyone and lets the pauser resume with Esc', () => {
    const store = createTestStore(
      makeSnapshot({
        selfSessionId: 'me',
        players,
        phase: 'playing',
        pause: { ...pause, pausedBySessionId: 'me', pausedByName: 'Me' },
      }),
    );
    renderWithProviders(<PauseOverlay />, { store });
    expect(screen.getByText(/Paused by Me/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(store.resumeGame).toHaveBeenCalled();
    expect(store.pauseGame).not.toHaveBeenCalled();
  });

  it('does not resume on Esc for a non-pauser', () => {
    const store = createTestStore(makeSnapshot({ selfSessionId: 'me', players, phase: 'playing', pause }));
    renderWithProviders(<PauseOverlay />, { store });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(store.resumeGame).not.toHaveBeenCalled();
  });

  it('confirms before ending the game (leader)', async () => {
    const store = createTestStore(
      makeSnapshot({ selfSessionId: 'bob', players, phase: 'playing', pause }),
    );
    renderWithProviders(<PauseOverlay />, { store });
    fireEvent.click(screen.getByRole('button', { name: /End Game/ }));
    expect(store.endGame).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'End Game' }));
    expect(store.endGame).toHaveBeenCalled();
  });

  it('leaves the party after confirming', async () => {
    const store = createTestStore(makeSnapshot({ selfSessionId: 'me', players, phase: 'playing', pause }));
    const { actions } = renderWithProviders(<PauseOverlay />, { store });
    fireEvent.click(screen.getByRole('button', { name: /Leave Party/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
    expect(actions.leaveParty).toHaveBeenCalled();
  });
});
