import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_GAME_TYPE,
  getGameModeDefinition,
  type GameType,
  type LobbySummary,
} from '@average.dev/barrowfolk-shared';
import {
  persistPlayerName,
  useGameSession,
} from '../context/GameSessionContext';
import {
  createLobby,
  fetchLobbies,
  joinLobbyById,
} from '../network/colyseusClient';

const LOBBY_POLL_INTERVAL_MS = 3000;

interface LobbyBrowserState {
  lobbies: LobbySummary[];
  lobbyName: string;
  gameType: GameType;
  maxPlayers: number;
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
}

type LobbyBrowserAction =
  | { type: 'LOAD_STARTED' }
  | { type: 'LOAD_SUCCEEDED'; payload: LobbySummary[] }
  | { type: 'LOAD_FAILED'; payload: string }
  | { type: 'LOBBY_NAME_CHANGED'; payload: string }
  | { type: 'GAME_TYPE_CHANGED'; payload: GameType }
  | { type: 'MAX_PLAYERS_CHANGED'; payload: number }
  | { type: 'SUBMIT_STARTED' }
  | { type: 'SUBMIT_FAILED'; payload: string }
  | { type: 'SUBMIT_FINISHED' };

const initialState: LobbyBrowserState = {
  lobbies: [],
  lobbyName: 'Barrow Keep',
  gameType: DEFAULT_GAME_TYPE,
  maxPlayers: getGameModeDefinition(DEFAULT_GAME_TYPE).defaultMaxPlayers,
  isLoading: true,
  isSubmitting: false,
  error: null,
};

function lobbyBrowserReducer(
  state: LobbyBrowserState,
  action: LobbyBrowserAction
): LobbyBrowserState {
  switch (action.type) {
    case 'LOAD_STARTED':
      return { ...state, isLoading: true };
    case 'LOAD_SUCCEEDED':
      return { ...state, lobbies: action.payload, isLoading: false, error: null };
    case 'LOAD_FAILED':
      return { ...state, isLoading: false, error: action.payload };
    case 'LOBBY_NAME_CHANGED':
      return { ...state, lobbyName: action.payload };
    case 'GAME_TYPE_CHANGED':
      return {
        ...state,
        gameType: action.payload,
        maxPlayers: getGameModeDefinition(action.payload).defaultMaxPlayers,
      };
    case 'MAX_PLAYERS_CHANGED':
      return { ...state, maxPlayers: action.payload };
    case 'SUBMIT_STARTED':
      return { ...state, isSubmitting: true, error: null };
    case 'SUBMIT_FAILED':
      return { ...state, isSubmitting: false, error: action.payload };
    case 'SUBMIT_FINISHED':
      return { ...state, isSubmitting: false };
    default:
      return state;
  }
}

export interface UseLobbyBrowserResult {
  playerName: string;
  lobbyName: string;
  gameType: GameType;
  maxPlayers: number;
  lobbies: LobbySummary[];
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  setPlayerName: (name: string) => void;
  setLobbyName: (name: string) => void;
  setGameType: (gameType: GameType) => void;
  setMaxPlayers: (count: number) => void;
  refreshLobbies: () => void;
  hostLobby: () => Promise<void>;
  joinLobby: (roomId: string) => Promise<void>;
}

export function useLobbyBrowser(): UseLobbyBrowserResult {
  const { state: session, dispatch: sessionDispatch } = useGameSession();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(lobbyBrowserReducer, initialState);
  const pollAbortRef = useRef<AbortController | null>(null);

  const loadLobbies = useCallback(async (showSpinner: boolean) => {
    pollAbortRef.current?.abort();
    const controller = new AbortController();
    pollAbortRef.current = controller;

    if (showSpinner) {
      dispatch({ type: 'LOAD_STARTED' });
    }

    try {
      const lobbies = await fetchLobbies(controller.signal);
      if (!controller.signal.aborted) {
        const sorted = [...lobbies].sort((a, b) => b.createdAt - a.createdAt);
        dispatch({ type: 'LOAD_SUCCEEDED', payload: sorted });
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message =
        err instanceof Error ? err.message : 'Unable to load active lobbies.';
      dispatch({ type: 'LOAD_FAILED', payload: message });
    }
  }, []);

  useEffect(() => {
    void loadLobbies(true);
    const intervalId = window.setInterval(() => {
      void loadLobbies(false);
    }, LOBBY_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      pollAbortRef.current?.abort();
    };
  }, [loadLobbies]);

  const setPlayerName = useCallback(
    (name: string) => {
      sessionDispatch({ type: 'PLAYER_NAME_CHANGED', payload: name });
      persistPlayerName(name);
    },
    [sessionDispatch]
  );

  const setLobbyName = useCallback((name: string) => {
    dispatch({ type: 'LOBBY_NAME_CHANGED', payload: name });
  }, []);

  const setGameType = useCallback((gameType: GameType) => {
    dispatch({ type: 'GAME_TYPE_CHANGED', payload: gameType });
  }, []);

  const setMaxPlayers = useCallback((count: number) => {
    dispatch({ type: 'MAX_PLAYERS_CHANGED', payload: count });
  }, []);

  const refreshLobbies = useCallback(() => {
    void loadLobbies(true);
  }, [loadLobbies]);

  const leavePreviousRoomIfNeeded = useCallback(async () => {
    if (!session.activeRoom) return;
    try {
      await session.activeRoom.leave();
    } catch {
      // Previous room may already be closed.
    }
    sessionDispatch({ type: 'ROOM_LEFT' });
  }, [session.activeRoom, sessionDispatch]);

  const hostLobby = useCallback(async () => {
    const trimmedPlayer = session.playerName.trim();
    const trimmedLobby = state.lobbyName.trim();

    if (!trimmedPlayer) {
      dispatch({ type: 'SUBMIT_FAILED', payload: 'Enter your fighter name before hosting.' });
      return;
    }
    if (!trimmedLobby) {
      dispatch({ type: 'SUBMIT_FAILED', payload: 'Enter a lobby name.' });
      return;
    }

    dispatch({ type: 'SUBMIT_STARTED' });
    sessionDispatch({ type: 'CONNECTION_STARTED' });

    try {
      await leavePreviousRoomIfNeeded();
      persistPlayerName(trimmedPlayer);
      const room = await createLobby({
        lobbyName: trimmedLobby,
        playerName: trimmedPlayer,
        gameType: state.gameType,
        maxPlayers: state.maxPlayers,
      });
      sessionDispatch({ type: 'ROOM_JOINED', payload: room });
      dispatch({ type: 'SUBMIT_FINISHED' });
      navigate(`/game/${room.roomId}`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to create lobby.';
      sessionDispatch({ type: 'CONNECTION_FAILED', payload: message });
      dispatch({ type: 'SUBMIT_FAILED', payload: message });
    }
  }, [
    leavePreviousRoomIfNeeded,
    navigate,
    session.playerName,
    sessionDispatch,
    state.gameType,
    state.lobbyName,
    state.maxPlayers,
  ]);

  const joinLobby = useCallback(
    async (roomId: string) => {
      const trimmedPlayer = session.playerName.trim();
      if (!trimmedPlayer) {
        dispatch({ type: 'SUBMIT_FAILED', payload: 'Enter your fighter name before joining.' });
        return;
      }

      dispatch({ type: 'SUBMIT_STARTED' });
      sessionDispatch({ type: 'CONNECTION_STARTED' });

      try {
        await leavePreviousRoomIfNeeded();
        persistPlayerName(trimmedPlayer);
        const room = await joinLobbyById(roomId, { playerName: trimmedPlayer });
        sessionDispatch({ type: 'ROOM_JOINED', payload: room });
        dispatch({ type: 'SUBMIT_FINISHED' });
        navigate(`/game/${room.roomId}`);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to join lobby.';
        sessionDispatch({ type: 'CONNECTION_FAILED', payload: message });
        dispatch({ type: 'SUBMIT_FAILED', payload: message });
        void loadLobbies(false);
      }
    },
    [leavePreviousRoomIfNeeded, loadLobbies, navigate, session.playerName, sessionDispatch]
  );

  return {
    playerName: session.playerName,
    lobbyName: state.lobbyName,
    gameType: state.gameType,
    maxPlayers: state.maxPlayers,
    lobbies: state.lobbies,
    isLoading: state.isLoading,
    isSubmitting: state.isSubmitting,
    error: state.error,
    setPlayerName,
    setLobbyName,
    setGameType,
    setMaxPlayers,
    refreshLobbies,
    hostLobby,
    joinLobby,
  };
}
