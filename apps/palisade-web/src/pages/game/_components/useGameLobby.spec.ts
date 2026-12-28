import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVER_UNREACHABLE_ERROR, useGameLobby } from './useGameLobby';

const leaveActiveRoomMock = vi.fn().mockResolvedValue(undefined);
const setActiveRoomMock = vi.fn();
const setPlayerNameMock = vi.fn();
const navigateMock = vi.fn();
const fetchServerHealthMock = vi.fn();
const fetchActiveGamesMock = vi.fn();
const preloadAssetsMock = vi.fn().mockResolvedValue({
  status: 'ready',
  loadedCount: 1,
  totalCount: 1,
  progressPercent: 100,
  currentAssetLabel: '',
  error: null,
});

vi.mock('../../../assets/AssetManager', () => ({
  assetManager: {
    preload: (keys: readonly string[]) => preloadAssetsMock(keys),
  },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
  useLocation: () => ({ state: null }),
}));

vi.mock('../../../context/GameSessionContext', () => ({
  useGameSession: () => ({
    playerName: 'Alden',
    setPlayerName: setPlayerNameMock,
    setActiveRoom: setActiveRoomMock,
    leaveActiveRoom: leaveActiveRoomMock,
  }),
}));

vi.mock('../../../network/colyseusClient', () => ({
  fetchServerHealth: (signal?: AbortSignal) => fetchServerHealthMock(signal),
  fetchActiveGames: (signal?: AbortSignal) => fetchActiveGamesMock(signal),
  createPalisadeGame: vi.fn(),
  extractRoomIdFromInput: (raw: string) => raw.trim(),
}));

describe('useGameLobby', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('leaves any orphaned room on mount and clears unreachable error once server recovers', async () => {
    fetchServerHealthMock.mockRejectedValueOnce(new Error('offline'));

    const { result } = renderHook(() => useGameLobby());
    expect(leaveActiveRoomMock).toHaveBeenCalledTimes(1);
    expect(preloadAssetsMock).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(result.current.state.serverStatus).toBe('offline');
      expect(result.current.state.error).toBe(SERVER_UNREACHABLE_ERROR);
    });

    // Server comes back online
    fetchServerHealthMock.mockResolvedValueOnce({ status: 'ok' });
    fetchActiveGamesMock.mockResolvedValueOnce([]);

    act(() => {
      result.current.refreshGames();
    });

    await waitFor(() => {
      expect(result.current.state.serverStatus).toBe('online');
      expect(result.current.state.error).toBe('');
    });
  });

  it('preserves form validation errors when a background games poll succeeds', async () => {
    fetchServerHealthMock.mockResolvedValue({ status: 'ok' });
    fetchActiveGamesMock.mockResolvedValue([]);

    const { result } = renderHook(() => useGameLobby());

    await waitFor(() => {
      expect(result.current.state.serverStatus).toBe('online');
    });

    act(() => {
      result.current.handleJoinById('   ');
    });
    expect(result.current.state.error).toBe('Enter a valid game code or invite URL.');

    act(() => {
      result.current.refreshGames();
    });

    await waitFor(() => {
      expect(fetchActiveGamesMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
    expect(result.current.state.error).toBe('Enter a valid game code or invite URL.');
  });
});
