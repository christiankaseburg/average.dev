import type { LobbySummary } from '@average.dev/jolly-jammin-shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { settingsStore } from '../../settings/settingsStore';
import { createTestActions, createTestStore, renderWithProviders } from '../../test/testUtils';
import * as client from '../../network/colyseusClient';
import { LandingPage } from './LandingPage';

vi.mock('../../network/colyseusClient', () => ({
  fetchLobbies: vi.fn(),
  fetchServerHealth: vi.fn(),
  clearReconnect: vi.fn(),
}));

const fetchLobbies = vi.mocked(client.fetchLobbies);
const fetchServerHealth = vi.mocked(client.fetchServerHealth);

const lobby: LobbySummary = {
  roomId: 'r1',
  lobbyName: "Alice's Party",
  leaderName: 'Alice',
  phase: 'lobby',
  playerCount: 1,
  maxPlayers: 4,
  createdAt: 0,
};

beforeEach(() => {
  fetchLobbies.mockReset();
  fetchServerHealth.mockReset();
  localStorage.clear();
  settingsStore.update({ playerName: 'Bob' });
});

describe('LandingPage', () => {
  it('lists lobbies from the server', async () => {
    fetchLobbies.mockResolvedValue([lobby]);
    renderWithProviders(<LandingPage />);
    expect(await screen.findByText("Alice's Party")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Host Game/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Play$/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Open Parties/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /How to Play/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Game room code')).toBeInTheDocument();
    expect(screen.getByTestId('seasonal-date-badge')).toHaveTextContent(/Season Theme/);
    expect(screen.getByTestId('seasonal-date-badge')).not.toHaveTextContent(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d+/);
    const header = screen.getByRole('banner');
    expect(header.contains(screen.getByTestId('seasonal-date-badge'))).toBe(false);
    expect(header.contains(screen.getByRole('tab', { name: /^Play$/ }))).toBe(true);
    expect(header.contains(screen.getByRole('tab', { name: /Open Parties/ }))).toBe(true);
    expect(header.contains(screen.getByRole('tab', { name: /How to Play/ }))).toBe(true);
    expect(screen.getByTestId('seasonal-scenery')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ready to Play?' })).toBeInTheDocument();
    expect(screen.getByAltText('Jolly Jammin')).toBeInTheDocument();
    expect(screen.getByAltText('Jolly Jammin controller giving a thumbs up')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Full Screen/i })).not.toBeInTheDocument();
  });

  it('swaps hero artwork when switching between Play, Open Parties, and How to Play tabs', async () => {
    fetchLobbies.mockResolvedValue([lobby]);
    renderWithProviders(<LandingPage />);

    expect(await screen.findByAltText('Jolly Jammin controller giving a thumbs up')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Open Parties/ }));
    expect(screen.getByRole('heading', { name: 'Open Parties' })).toBeInTheDocument();
    expect(screen.getByAltText('Jolly Jammin controller waving')).toHaveAttribute(
      'src',
      expect.stringContaining('wave.webp'),
    );

    fireEvent.click(screen.getByRole('tab', { name: /How to Play/ }));
    expect(screen.getByRole('heading', { name: 'How to Play' })).toBeInTheDocument();
    expect(screen.getByAltText('Jolly Jammin controller reading How to Play guide')).toHaveAttribute(
      'src',
      expect.stringContaining('how_to_play.webp'),
    );
  });

  it('shows the empty state', async () => {
    fetchLobbies.mockResolvedValue([]);
    renderWithProviders(<LandingPage />);
    expect(await screen.findByText('No parties yet — host one!')).toBeInTheDocument();
  });

  it('shows an error state when the server is unreachable', async () => {
    fetchLobbies.mockRejectedValue(new Error('down'));
    fetchServerHealth.mockRejectedValue(new Error('down'));
    renderWithProviders(<LandingPage />);
    expect(await screen.findByText("Can't reach the party server")).toBeInTheDocument();
  });

  it('polls again after the interval', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fetchLobbies.mockResolvedValue([]);
      renderWithProviders(<LandingPage />);
      await waitFor(() => expect(fetchLobbies).toHaveBeenCalledTimes(1));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3100);
      });
      expect(fetchLobbies.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('joins a lobby through the party actions', async () => {
    fetchLobbies.mockResolvedValue([lobby]);
    const actions = createTestActions();
    renderWithProviders(<LandingPage />, { actions });
    fireEvent.click(await screen.findByRole('button', { name: "Join Alice's Party" }));
    await waitFor(() => expect(actions.joinParty).toHaveBeenCalledWith('r1'));
  });

  it('asks for a name before joining when none is saved', async () => {
    settingsStore.update({ playerName: '' });
    fetchLobbies.mockResolvedValue([lobby]);
    const actions = createTestActions();
    renderWithProviders(<LandingPage />, { actions });
    fireEvent.click(await screen.findByRole('button', { name: "Join Alice's Party" }));
    const input = await screen.findByLabelText('Player name');
    fireEvent.change(input, { target: { value: 'Zed' } });
    fireEvent.click(screen.getByRole('button', { name: /Let's go/ }));
    await waitFor(() => expect(actions.joinParty).toHaveBeenCalledWith('r1'));
    expect(settingsStore.get().playerName).toBe('Zed');
  });

  it('hosts with a prefilled lobby name', async () => {
    fetchLobbies.mockResolvedValue([]);
    const actions = createTestActions();
    renderWithProviders(<LandingPage />, { actions });
    fireEvent.click(screen.getByRole('button', { name: /Host Game/ }));
    const input = await screen.findByDisplayValue("Bob's Party");
    expect(input).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Start the party/ }));
    await waitFor(() => expect(actions.hostParty).toHaveBeenCalledWith("Bob's Party"));
  });

  it('leaves a stale party when landing here', async () => {
    fetchLobbies.mockResolvedValue([]);
    const store = createTestStore();
    renderWithProviders(<LandingPage />, { store });
    expect(store.leave).toHaveBeenCalled();
  });

  it('refreshes open parties manually from the Open Parties tab', async () => {
    fetchLobbies.mockResolvedValueOnce([]).mockResolvedValueOnce([lobby]);
    renderWithProviders(<LandingPage />);

    expect(await screen.findByText('No parties yet — host one!')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Open Parties/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh parties' }));
    expect(await screen.findByText("Alice's Party")).toBeInTheDocument();
    expect(fetchLobbies).toHaveBeenCalledTimes(2);
  });

  it('refreshes active parties manually from the Play tab and recovers from errors', async () => {
    fetchLobbies.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([lobby]);
    fetchServerHealth.mockRejectedValueOnce(new Error('down'));
    renderWithProviders(<LandingPage />);

    expect(await screen.findByText("Can't reach the party server")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh active parties' }));
    expect(await screen.findByText("Alice's Party")).toBeInTheDocument();
    expect(fetchLobbies).toHaveBeenCalledTimes(2);
  });
});
