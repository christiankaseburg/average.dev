import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react';
import type { Room } from '@colyseus/sdk';

export const PLAYER_NAME_STORAGE_KEY = 'barrowfolk_player_name';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface GameSessionState {
  activeRoom: Room | null;
  playerName: string;
  connectionStatus: ConnectionStatus;
  error: string | null;
}

export type GameSessionAction =
  | { type: 'PLAYER_NAME_CHANGED'; payload: string }
  | { type: 'CONNECTION_STARTED' }
  | { type: 'ROOM_JOINED'; payload: Room }
  | { type: 'ROOM_LEFT' }
  | { type: 'CONNECTION_FAILED'; payload: string };

function readStoredPlayerName(): string {
  try {
    return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function persistPlayerName(name: string): void {
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name);
  } catch {
    // Ignore storage errors (private browsing, quota exceeded, etc.)
  }
}

function getInitialGameSessionState(): GameSessionState {
  return {
    activeRoom: null,
    playerName: readStoredPlayerName(),
    connectionStatus: 'idle',
    error: null,
  };
}

function gameSessionReducer(
  state: GameSessionState,
  action: GameSessionAction
): GameSessionState {
  switch (action.type) {
    case 'PLAYER_NAME_CHANGED':
      return { ...state, playerName: action.payload };
    case 'CONNECTION_STARTED':
      return { ...state, connectionStatus: 'connecting', error: null };
    case 'ROOM_JOINED':
      return {
        ...state,
        activeRoom: action.payload,
        connectionStatus: 'connected',
        error: null,
      };
    case 'ROOM_LEFT':
      return {
        ...state,
        activeRoom: null,
        connectionStatus: 'idle',
        error: null,
      };
    case 'CONNECTION_FAILED':
      return {
        ...state,
        activeRoom: null,
        connectionStatus: 'error',
        error: action.payload,
      };
    default:
      return state;
  }
}

interface GameSessionContextValue {
  state: GameSessionState;
  dispatch: Dispatch<GameSessionAction>;
}

const GameSessionContext = createContext<GameSessionContextValue | null>(null);

export function GameSessionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(
    gameSessionReducer,
    undefined,
    getInitialGameSessionState
  );
  const value = useMemo(() => ({ state, dispatch }), [state]);

  return (
    <GameSessionContext.Provider value={value}>
      {children}
    </GameSessionContext.Provider>
  );
}

export function useGameSession(): GameSessionContextValue {
  const ctx = useContext(GameSessionContext);
  if (!ctx) {
    throw new Error('useGameSession must be used inside GameSessionProvider');
  }
  return ctx;
}
