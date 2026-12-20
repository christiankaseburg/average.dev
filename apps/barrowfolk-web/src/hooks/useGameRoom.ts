import { useCallback, useEffect, useReducer, useRef, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GAME_CONSTANTS,
  MESSAGE_TYPES,
  type ChatMessagePayload,
  type MatchPhase,
  type PlayerInputPayload,
  type PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';
import {
  persistPlayerName,
  useGameSession,
} from '../context/GameSessionContext';
import { joinLobbyById } from '../network/colyseusClient';

interface RawPlayerState {
  sessionId?: string;
  name?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  health?: number;
  maxHealth?: number;
  isAlive?: boolean;
  weapon?: PlayerSnapshot['weapon'];
  action?: PlayerSnapshot['action'];
  isHost?: boolean;
}

interface RawChatMessageState {
  id?: string;
  senderSessionId?: string;
  senderName?: string;
  text?: string;
  timestamp?: number;
}

interface RawBattleRoyaleState {
  lobbyName?: string;
  phase?: MatchPhase;
  hostSessionId?: string;
  maxPlayers?: number;
  arenaSize?: number;
  players?: Map<string, RawPlayerState> | Record<string, RawPlayerState>;
  messages?: Iterable<RawChatMessageState>;
}

interface RoomSnapshotState {
  lobbyName: string;
  phase: MatchPhase;
  hostSessionId: string;
  maxPlayers: number;
  arenaSize: number;
  players: PlayerSnapshot[];
  messages: ChatMessagePayload[];
  disconnectedMessage: string | null;
  isRejoining: boolean;
  rejoinError: string | null;
}

type RoomSnapshotAction =
  | {
      type: 'STATE_SYNCED';
      payload: Omit<
        RoomSnapshotState,
        'disconnectedMessage' | 'isRejoining' | 'rejoinError'
      >;
    }
  | { type: 'DISCONNECTED'; payload: string }
  | { type: 'REJOIN_STARTED' }
  | { type: 'REJOIN_SUCCEEDED' }
  | { type: 'REJOIN_FAILED'; payload: string };

const initialSnapshotState: RoomSnapshotState = {
  lobbyName: 'Barrowfolk Arena',
  phase: 'lobby',
  hostSessionId: '',
  maxPlayers: GAME_CONSTANTS.MAX_PLAYERS_DEFAULT,
  arenaSize: GAME_CONSTANTS.ARENA_SIZE,
  players: [],
  messages: [],
  disconnectedMessage: null,
  isRejoining: false,
  rejoinError: null,
};

function roomSnapshotReducer(
  state: RoomSnapshotState,
  action: RoomSnapshotAction
): RoomSnapshotState {
  switch (action.type) {
    case 'STATE_SYNCED':
      return {
        ...state,
        ...action.payload,
        disconnectedMessage: null,
        rejoinError: null,
      };
    case 'DISCONNECTED':
      return { ...state, disconnectedMessage: action.payload };
    case 'REJOIN_STARTED':
      return { ...state, isRejoining: true, rejoinError: null };
    case 'REJOIN_SUCCEEDED':
      return {
        ...state,
        isRejoining: false,
        rejoinError: null,
        disconnectedMessage: null,
      };
    case 'REJOIN_FAILED':
      return { ...state, isRejoining: false, rejoinError: action.payload };
    default:
      return state;
  }
}

function extractPlayers(rawPlayers: RawBattleRoyaleState['players']): PlayerSnapshot[] {
  if (!rawPlayers) return [];
  const entries: RawPlayerState[] = [];

  if (typeof (rawPlayers as Map<string, RawPlayerState>).forEach === 'function') {
    (rawPlayers as Map<string, RawPlayerState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawPlayers)) {
      if (value) entries.push(value);
    }
  }

  return entries
    .map((p): PlayerSnapshot => ({
      sessionId: p.sessionId ?? '',
      name: p.name ?? 'Wanderer',
      x: p.x ?? 0,
      y: p.y ?? 0,
      z: p.z ?? 0,
      rotationY: p.rotationY ?? 0,
      health: p.health ?? GAME_CONSTANTS.DEFAULT_MAX_HEALTH,
      maxHealth: p.maxHealth ?? GAME_CONSTANTS.DEFAULT_MAX_HEALTH,
      isAlive: p.isAlive ?? true,
      weapon: p.weapon ?? 'unarmed',
      action: p.action ?? 'idle',
      isHost: Boolean(p.isHost),
    }))
    .sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function extractMessages(rawMessages: RawBattleRoyaleState['messages']): ChatMessagePayload[] {
  if (!rawMessages) return [];
  const result: ChatMessagePayload[] = [];
  for (const msg of rawMessages) {
    if (!msg) continue;
    result.push({
      id: msg.id ?? `${msg.timestamp ?? 0}-${result.length}`,
      senderSessionId: msg.senderSessionId ?? 'unknown',
      senderName: msg.senderName ?? 'Unknown',
      text: msg.text ?? '',
      timestamp: msg.timestamp ?? 0,
    });
  }
  return result;
}

function computeHudSignature(
  lobbyName: string,
  phase: MatchPhase,
  hostSessionId: string,
  maxPlayers: number,
  arenaSize: number,
  players: PlayerSnapshot[],
  messages: ChatMessagePayload[]
): string {
  const rosterSig = players
    .map((p) => `${p.sessionId}:${p.name}:${p.isHost ? 1 : 0}`)
    .join(',');
  const lastMsgId = messages.length > 0 ? messages[messages.length - 1].id : '';
  return `${lobbyName}|${phase}|${hostSessionId}|${maxPlayers}|${arenaSize}|${rosterSig}|${messages.length}:${lastMsgId}`;
}

export interface UseGameRoomResult extends RoomSnapshotState {
  roomId: string;
  localSessionId: string;
  isHost: boolean;
  isConnected: boolean;
  savedPlayerName: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  sendChatMessage: (text: string) => void;
  sendPlayerInput: (input: PlayerInputPayload) => void;
  startMatch: () => void;
  leaveRoom: () => Promise<void>;
  rejoinWithName: (name: string) => Promise<void>;
  backToLobbies: () => void;
}

export function useGameRoom(roomIdParam: string | undefined): UseGameRoomResult {
  const { state: session, dispatch: sessionDispatch } = useGameSession();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(roomSnapshotReducer, initialSnapshotState);
  const intentionalLeaveRef = useRef(false);
  const playersRef = useRef<Map<string, PlayerSnapshot>>(new Map());
  const hudSignatureRef = useRef('');

  const roomId = roomIdParam ?? '';
  const activeRoom =
    session.activeRoom && (!roomId || session.activeRoom.roomId === roomId)
      ? session.activeRoom
      : null;

  useEffect(() => {
    if (!activeRoom) {
      playersRef.current = new Map();
      hudSignatureRef.current = '';
      return;
    }

    intentionalLeaveRef.current = false;

    const syncFromState = (rawState: RawBattleRoyaleState | undefined): void => {
      if (!rawState) return;

      const players = extractPlayers(rawState.players);
      const nextPlayersMap = new Map<string, PlayerSnapshot>();
      for (const player of players) {
        nextPlayersMap.set(player.sessionId, player);
      }
      playersRef.current = nextPlayersMap;

      const lobbyName = rawState.lobbyName ?? 'Barrowfolk Arena';
      const phase = rawState.phase ?? 'lobby';
      const hostSessionId = rawState.hostSessionId ?? '';
      const maxPlayers = rawState.maxPlayers ?? GAME_CONSTANTS.MAX_PLAYERS_DEFAULT;
      const arenaSize = rawState.arenaSize ?? GAME_CONSTANTS.ARENA_SIZE;
      const messages = extractMessages(rawState.messages);

      // Avoid re-rendering the React HUD on every 30Hz movement tick.
      const nextSignature = computeHudSignature(
        lobbyName,
        phase,
        hostSessionId,
        maxPlayers,
        arenaSize,
        players,
        messages
      );
      if (nextSignature === hudSignatureRef.current) return;
      hudSignatureRef.current = nextSignature;

      dispatch({
        type: 'STATE_SYNCED',
        payload: {
          lobbyName,
          phase,
          hostSessionId,
          maxPlayers,
          arenaSize,
          players,
          messages,
        },
      });
    };

    syncFromState(activeRoom.state as RawBattleRoyaleState | undefined);

    const handleStateChange = (nextState: RawBattleRoyaleState): void => {
      syncFromState(nextState);
    };

    const handleLeave = (code: number): void => {
      if (intentionalLeaveRef.current) return;
      dispatch({
        type: 'DISCONNECTED',
        payload: `Disconnected from lobby (code ${code}).`,
      });
      sessionDispatch({ type: 'ROOM_LEFT' });
    };

    activeRoom.onStateChange(handleStateChange);
    activeRoom.onLeave(handleLeave);

    return () => {
      // Do NOT call activeRoom.leave() here — React 19 StrictMode mounts/unmounts effects in dev.
      activeRoom.onStateChange.remove(handleStateChange);
      activeRoom.onLeave.remove(handleLeave);
    };
  }, [activeRoom, sessionDispatch]);

  const sendChatMessage = useCallback(
    (text: string) => {
      if (!activeRoom) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      activeRoom.send(MESSAGE_TYPES.CHAT, trimmed);
    },
    [activeRoom]
  );

  const sendPlayerInput = useCallback(
    (input: PlayerInputPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.PLAYER_INPUT, input);
    },
    [activeRoom]
  );

  const startMatch = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.START_MATCH);
  }, [activeRoom]);

  const leaveRoom = useCallback(async () => {
    intentionalLeaveRef.current = true;
    if (activeRoom) {
      try {
        await activeRoom.leave();
      } catch {
        // Ignore errors when leaving an already-closed room.
      }
    }
    sessionDispatch({ type: 'ROOM_LEFT' });
    navigate('/');
  }, [activeRoom, navigate, sessionDispatch]);

  const rejoinWithName = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!roomId) {
        dispatch({ type: 'REJOIN_FAILED', payload: 'Missing lobby room ID.' });
        return;
      }
      if (!trimmed) {
        dispatch({ type: 'REJOIN_FAILED', payload: 'Enter your fighter name to join.' });
        return;
      }

      dispatch({ type: 'REJOIN_STARTED' });
      sessionDispatch({ type: 'PLAYER_NAME_CHANGED', payload: trimmed });
      persistPlayerName(trimmed);

      try {
        const room = await joinLobbyById(roomId, { playerName: trimmed });
        sessionDispatch({ type: 'ROOM_JOINED', payload: room });
        dispatch({ type: 'REJOIN_SUCCEEDED' });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unable to join this lobby.';
        dispatch({ type: 'REJOIN_FAILED', payload: message });
      }
    },
    [roomId, sessionDispatch]
  );

  const backToLobbies = useCallback(() => {
    navigate('/');
  }, [navigate]);

  const localSessionId = activeRoom?.sessionId ?? '';

  return {
    ...state,
    roomId,
    localSessionId,
    isHost: Boolean(localSessionId && localSessionId === state.hostSessionId),
    isConnected: Boolean(activeRoom),
    savedPlayerName: session.playerName,
    playersRef,
    sendChatMessage,
    sendPlayerInput,
    startMatch,
    leaveRoom,
    rejoinWithName,
    backToLobbies,
  };
}
