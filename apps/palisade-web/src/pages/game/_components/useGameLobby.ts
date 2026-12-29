import { useCallback, useEffect, useReducer, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  DEFAULT_GAME_NAME,
  MAP_CATALOG,
  MATCH_PRELOAD_ASSET_KEYS,
  getDefaultGameMapDefinition,
  getMapDefinition,
  getRequiredMapAssetKeys,
  type GameModeId,
  type GameSummary,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../../assets/AssetManager';
import { useGameSession } from '../../../context/GameSessionContext';
import {
  createPalisadeGame,
  extractRoomIdFromInput,
  fetchActiveGames,
  fetchServerHealth,
} from '../../../network/colyseusClient';

export type ServerStatus = 'checking' | 'online' | 'offline';
export type FindGamesTab = 'available' | 'friends';

export const SERVER_UNREACHABLE_ERROR =
  'Unable to reach the Palisade game server. Ensure palisade-api is running.';

interface GameLobbyState {
  playerName: string;
  gameName: string;
  selectedMapId: string;
  selectedGameMode: GameModeId;
  joinInput: string;
  games: GameSummary[];
  serverStatus: ServerStatus;
  isLoadingGames: boolean;
  isCreating: boolean;
  error: string;
}

type GameLobbyAction =
  | { type: 'SET_PLAYER_NAME'; payload: string }
  | { type: 'SET_GAME_NAME'; payload: string }
  | { type: 'SET_MAP_ID'; payload: string }
  | { type: 'SET_GAME_MODE'; payload: GameModeId }
  | { type: 'SET_JOIN_INPUT'; payload: string }
  | { type: 'SET_SERVER_STATUS'; payload: ServerStatus }
  | { type: 'GAMES_LOAD_STARTED' }
  | { type: 'GAMES_LOAD_SUCCEEDED'; payload: GameSummary[] }
  | { type: 'GAMES_LOAD_FAILED'; payload: string }
  | { type: 'CREATE_STARTED' }
  | { type: 'CREATE_FAILED'; payload: string }
  | { type: 'SET_ERROR'; payload: string }
  | { type: 'CLEAR_ERROR' };

function lobbyReducer(state: GameLobbyState, action: GameLobbyAction): GameLobbyState {
  switch (action.type) {
    case 'SET_PLAYER_NAME':
      return { ...state, playerName: action.payload };
    case 'SET_GAME_NAME':
      return { ...state, gameName: action.payload };
    case 'SET_MAP_ID': {
      const nextMap = getMapDefinition(action.payload) ?? getDefaultGameMapDefinition();
      const nextMode = nextMap.supportedModes.includes(state.selectedGameMode)
        ? state.selectedGameMode
        : nextMap.defaultGameMode;
      return { ...state, selectedMapId: nextMap.id, selectedGameMode: nextMode };
    }
    case 'SET_GAME_MODE':
      return { ...state, selectedGameMode: action.payload };
    case 'SET_JOIN_INPUT':
      return { ...state, joinInput: action.payload, error: '' };
    case 'SET_SERVER_STATUS':
      return { ...state, serverStatus: action.payload };
    case 'GAMES_LOAD_STARTED':
      return { ...state, isLoadingGames: true };
    case 'GAMES_LOAD_SUCCEEDED':
      return {
        ...state,
        isLoadingGames: false,
        serverStatus: 'online',
        games: action.payload,
        error: state.error === SERVER_UNREACHABLE_ERROR ? '' : state.error,
      };
    case 'GAMES_LOAD_FAILED':
      return {
        ...state,
        isLoadingGames: false,
        error: action.payload,
      };
    case 'CREATE_STARTED':
      return { ...state, isCreating: true, error: '' };
    case 'CREATE_FAILED':
      return { ...state, isCreating: false, error: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'CLEAR_ERROR':
      return { ...state, error: '' };
    default:
      return state;
  }
}

export function useGameLobby() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as { kickedMessage?: string } | null;
  const initialError =
    typeof locationState?.kickedMessage === 'string'
      ? locationState.kickedMessage
      : '';
  const {
    playerName: storedPlayerName,
    setPlayerName,
    setActiveRoom,
    leaveActiveRoom,
  } = useGameSession();

  const [state, dispatch] = useReducer(lobbyReducer, {
    playerName: storedPlayerName,
    gameName: DEFAULT_GAME_NAME,
    selectedMapId: DEFAULT_GAME_MAP_ID,
    selectedGameMode: DEFAULT_GAME_MODE,
    joinInput: '',
    games: [],
    serverStatus: 'checking',
    isLoadingGames: false,
    isCreating: false,
    error: initialError,
  });

  const [activeTab, setActiveTab] = useState<FindGamesTab>('available');
  const [searchQuery, setSearchQuery] = useState('');
  const [mapFilter, setMapFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [isJoinCodeOpen, setIsJoinCodeOpen] = useState(false);

  useEffect(() => {
    void leaveActiveRoom();
  }, [leaveActiveRoom]);

  // Warm up core 3D models and default map assets in the background.
  useEffect(() => {
    const defaultMap = getDefaultGameMapDefinition();
    void assetManager.preload([
      ...MATCH_PRELOAD_ASSET_KEYS,
      ...getRequiredMapAssetKeys(defaultMap),
    ]);
  }, []);

  const refreshGames = useCallback(async (signal?: AbortSignal): Promise<void> => {
    dispatch({ type: 'GAMES_LOAD_STARTED' });
    try {
      await fetchServerHealth(signal);
      const games = await fetchActiveGames(signal);
      dispatch({ type: 'GAMES_LOAD_SUCCEEDED', payload: games });
    } catch {
      if (signal?.aborted) {
        return;
      }
      dispatch({ type: 'SET_SERVER_STATUS', payload: 'offline' });
      dispatch({
        type: 'GAMES_LOAD_FAILED',
        payload: SERVER_UNREACHABLE_ERROR,
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshGames(controller.signal);
    const interval = window.setInterval(() => {
      void refreshGames(controller.signal);
    }, 3000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [refreshGames]);

  const handlePlayerNameChange = useCallback(
    (value: string) => {
      dispatch({ type: 'SET_PLAYER_NAME', payload: value });
      setPlayerName(value);
    },
    [setPlayerName]
  );

  const handleGameNameChange = useCallback((value: string) => {
    dispatch({ type: 'SET_GAME_NAME', payload: value });
  }, []);

  const handleMapChange = useCallback((mapId: string) => {
    dispatch({ type: 'SET_MAP_ID', payload: mapId });
  }, []);

  const handleGameModeChange = useCallback((mode: GameModeId) => {
    dispatch({ type: 'SET_GAME_MODE', payload: mode });
  }, []);

  const handleJoinInputChange = useCallback((value: string) => {
    dispatch({ type: 'SET_JOIN_INPUT', payload: value });
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
    setPage(1);
  }, []);

  const handleMapFilterChange = useCallback((value: string) => {
    setMapFilter(value);
    setPage(1);
  }, []);

  const handleModeFilterChange = useCallback((value: string) => {
    setModeFilter(value);
    setPage(1);
  }, []);

  const handleCreateGame = useCallback(async (): Promise<void> => {
    dispatch({ type: 'CREATE_STARTED' });
    try {
      const trimmedName = state.playerName.trim();
      setPlayerName(trimmedName);
      const room = await createPalisadeGame({
        gameName: state.gameName.trim() || DEFAULT_GAME_NAME,
        playerName: trimmedName || undefined,
        mapId: state.selectedMapId,
        gameMode: state.selectedGameMode,
      });
      setActiveRoom(room);
      navigate(`/game/${encodeURIComponent(room.roomId)}`);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to create a game room.';
      dispatch({ type: 'CREATE_FAILED', payload: message });
    }
  }, [
    navigate,
    setActiveRoom,
    setPlayerName,
    state.gameName,
    state.playerName,
    state.selectedGameMode,
    state.selectedMapId,
  ]);

  const handleJoinById = useCallback(
    (roomId: string): void => {
      const cleaned = extractRoomIdFromInput(roomId);
      if (!cleaned) {
        dispatch({ type: 'SET_ERROR', payload: 'Enter a valid game code or invite URL.' });
        return;
      }
      setPlayerName(state.playerName.trim());
      setIsJoinCodeOpen(false);
      navigate(`/game/${encodeURIComponent(cleaned)}`);
    },
    [navigate, setPlayerName, state.playerName]
  );

  const handleJoinSubmit = useCallback(
    (event: FormEvent): void => {
      event.preventDefault();
      handleJoinById(state.joinInput);
    },
    [handleJoinById, state.joinInput]
  );

  return {
    state,
    availableMaps: MAP_CATALOG,
    activeTab,
    searchQuery,
    mapFilter,
    modeFilter,
    page,
    isJoinCodeOpen,
    setActiveTab,
    setPage,
    setIsJoinCodeOpen,
    handleSearchChange,
    handleMapFilterChange,
    handleModeFilterChange,
    handlePlayerNameChange,
    handleGameNameChange,
    handleMapChange,
    handleGameModeChange,
    handleJoinInputChange,
    handleCreateGame,
    handleJoinById,
    handleJoinSubmit,
    refreshGames: () => void refreshGames(),
  };
}
