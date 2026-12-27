import type { Room } from '@colyseus/sdk';
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface GameSessionContextValue {
  activeRoom: Room | null;
  playerName: string;
  setPlayerName: (name: string) => void;
  setActiveRoom: (room: Room | null) => void;
  consumeRoomIfMatches: (roomId: string) => Room | null;
  leaveActiveRoom: () => Promise<void>;
}

const STORAGE_KEY_NAME = 'palisade.playerName';

function readStoredPlayerName(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY_NAME) ?? '';
  } catch {
    return '';
  }
}

const GameSessionContext = createContext<GameSessionContextValue | null>(null);

export function GameSessionProvider({ children }: { children: ReactNode }) {
  const [activeRoom, setActiveRoomState] = useState<Room | null>(null);
  const [playerName, setPlayerNameState] = useState<string>(() => readStoredPlayerName());
  const roomRef = useRef<Room | null>(null);

  const setPlayerName = useCallback((name: string) => {
    setPlayerNameState(name);
    try {
      window.localStorage.setItem(STORAGE_KEY_NAME, name);
    } catch {
      // ignore storage errors on restricted mobile browsers
    }
  }, []);

  const setActiveRoom = useCallback((room: Room | null) => {
    const previous = roomRef.current;
    if (previous && previous !== room && previous.roomId !== room?.roomId) {
      void previous.leave().catch(() => undefined);
    }
    roomRef.current = room;
    setActiveRoomState(room);
  }, []);

  const consumeRoomIfMatches = useCallback((roomId: string): Room | null => {
    const current = roomRef.current;
    if (current && current.roomId === roomId) {
      return current;
    }
    return null;
  }, []);

  const leaveActiveRoom = useCallback(async (): Promise<void> => {
    const current = roomRef.current;
    roomRef.current = null;
    setActiveRoomState(null);
    if (current) {
      try {
        await current.leave();
      } catch {
        // room may already be closed
      }
    }
  }, []);

  return (
    <GameSessionContext.Provider
      value={{
        activeRoom,
        playerName,
        setPlayerName,
        setActiveRoom,
        consumeRoomIfMatches,
        leaveActiveRoom,
      }}
    >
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
