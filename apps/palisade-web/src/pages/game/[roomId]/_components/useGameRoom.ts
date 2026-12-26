import type { Room } from '@colyseus/sdk';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RenderPlayerBox } from '../../../../engine/core/SceneLayer';
import { useGameSession } from '../../../../context/GameSessionContext';
import { joinPalisadeGameById } from '../../../../network/colyseusClient';

interface RawPlayerBoxState {
  sessionId?: string;
  name?: string;
  color?: string;
  x?: number;
  y?: number;
  z?: number;
  joinOrder?: number;
}

interface RawPalisadeState {
  gameName?: string;
  players?: Iterable<RawPlayerBoxState> & {
    forEach?: (cb: (player: RawPlayerBoxState, key: string) => void) => void;
  };
}

function extractPlayers(room: Room): RenderPlayerBox[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.players) {
    return [];
  }

  const players: Array<RenderPlayerBox & { joinOrder: number }> = [];
  const collect = (player: RawPlayerBoxState, key: string): void => {
    const sessionId = player.sessionId || key;
    players.push({
      sessionId,
      name: player.name || 'Settler',
      color: player.color || '#2F855A',
      x: typeof player.x === 'number' ? player.x : 0,
      y: typeof player.y === 'number' ? player.y : 0.5,
      z: typeof player.z === 'number' ? player.z : 0,
      joinOrder: typeof player.joinOrder === 'number' ? player.joinOrder : 0,
      isLocal: sessionId === room.sessionId,
    });
  };

  if (typeof rawState.players.forEach === 'function') {
    rawState.players.forEach(collect);
  } else {
    let idx = 0;
    for (const player of rawState.players) {
      collect(player, player.sessionId || String(idx));
      idx += 1;
    }
  }

  players.sort((a, b) => a.joinOrder - b.joinOrder);
  return players.map(({ joinOrder: _order, ...rest }) => rest);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy copy for non-HTTPS LAN URLs on mobile
    }
  }

  try {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch {
    return false;
  }
}

type ConnectionStatus = 'connecting' | 'connected' | 'error';

interface GameRoomState {
  status: ConnectionStatus;
  gameName: string;
  players: RenderPlayerBox[];
  error: string;
  copied: boolean;
  resetCameraSeq: number;
}

type GameRoomAction =
  | { type: 'CONNECT_STARTED' }
  | { type: 'STATE_SYNCED'; payload: { gameName: string; players: RenderPlayerBox[] } }
  | { type: 'CONNECT_FAILED'; payload: string }
  | { type: 'SET_COPIED'; payload: boolean }
  | { type: 'CAMERA_RESET_REQUESTED' };

function roomReducer(state: GameRoomState, action: GameRoomAction): GameRoomState {
  switch (action.type) {
    case 'CONNECT_STARTED':
      return { ...state, status: 'connecting', error: '' };
    case 'STATE_SYNCED':
      return {
        ...state,
        status: 'connected',
        gameName: action.payload.gameName,
        players: action.payload.players,
        error: '',
      };
    case 'CONNECT_FAILED':
      return { ...state, status: 'error', error: action.payload };
    case 'SET_COPIED':
      return { ...state, copied: action.payload };
    case 'CAMERA_RESET_REQUESTED':
      return { ...state, resetCameraSeq: state.resetCameraSeq + 1 };
    default:
      return state;
  }
}

export function useGameRoom(roomId: string) {
  const navigate = useNavigate();
  const { playerName, consumeRoomIfMatches, setActiveRoom, leaveActiveRoom } = useGameSession();
  const [activeRoomRef, setActiveRoomRef] = useState<Room | null>(null);

  const [state, dispatch] = useReducer(roomReducer, {
    status: 'connecting',
    gameName: 'Palisade Game',
    players: [],
    error: '',
    copied: false,
    resetCameraSeq: 0,
  });

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/game/${encodeURIComponent(roomId)}`
      : `/game/${encodeURIComponent(roomId)}`;

  useEffect(() => {
    let cancelled = false;
    let joinedRoom: Room | null = null;

    const syncSnapshot = (room: Room): void => {
      const rawState = room.state as RawPalisadeState | undefined;
      dispatch({
        type: 'STATE_SYNCED',
        payload: {
          gameName: rawState?.gameName || 'Palisade Game',
          players: extractPlayers(room),
        },
      });
    };

    const connect = async (): Promise<void> => {
      dispatch({ type: 'CONNECT_STARTED' });
      try {
        const existing = consumeRoomIfMatches(roomId);
        const room =
          existing ??
          (await joinPalisadeGameById(roomId, {
            playerName: playerName.trim() || undefined,
          }));

        if (cancelled) {
          if (!existing) {
            await room.leave();
          }
          return;
        }

        joinedRoom = room;
        setActiveRoom(room);
        setActiveRoomRef(room);
        syncSnapshot(room);

        room.onStateChange(() => {
          if (!cancelled) {
            syncSnapshot(room);
          }
        });
      } catch (error: unknown) {
        if (cancelled) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Could not join this game. It may have ended after all players left.';
        dispatch({ type: 'CONNECT_FAILED', payload: message });
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (joinedRoom) {
        joinedRoom.removeAllListeners();
      }
    };
  }, [consumeRoomIfMatches, playerName, roomId, setActiveRoom]);

  const handleCopyShareLink = useCallback(async (): Promise<void> => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      dispatch({ type: 'SET_COPIED', payload: true });
      window.setTimeout(() => dispatch({ type: 'SET_COPIED', payload: false }), 2000);
    }
  }, [shareUrl]);

  const handleLeaveGame = useCallback(async (): Promise<void> => {
    await leaveActiveRoom();
    setActiveRoomRef(null);
    navigate('/game');
  }, [leaveActiveRoom, navigate]);

  const handleResetCamera = useCallback((): void => {
    dispatch({ type: 'CAMERA_RESET_REQUESTED' });
  }, []);

  return {
    state,
    roomId,
    shareUrl,
    isConnected: Boolean(activeRoomRef) && state.status === 'connected',
    handleCopyShareLink,
    handleLeaveGame,
    handleResetCamera,
    handleBackToLobby: () => navigate('/game'),
  };
}
