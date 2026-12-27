import type { Room } from '@colyseus/sdk';
import {
  CORE_STRUCTURES,
  PALISADE_MESSAGES,
  SIM_RATE_HZ,
  normalizeYaw,
  type PlayerAction,
  type PlayerInputPayload,
  type StructurePlacementInput,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBuildMode } from '../../../../components/builder/useBuildMode';
import type { CameraModeId } from '../../../../engine/camera/CameraMode';
import type { PalisadeEngine } from '../../../../engine/core/PalisadeEngine';
import type { RenderPlayerBox } from '../../../../engine/core/SceneLayer';
import {
  KeyboardMovementInput,
  type MovementKeyState,
} from '../../../../engine/input/KeyboardMovementInput';
import { useGameSession } from '../../../../context/GameSessionContext';
import { joinPalisadeGameById } from '../../../../network/colyseusClient';

interface RawPlayerBoxState {
  sessionId?: string;
  name?: string;
  color?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  vx?: number;
  vz?: number;
  action?: string;
  lastInputSeq?: number;
  joinOrder?: number;
}

interface RawStructureState {
  id?: string;
  structureId?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  ownerSessionId?: string;
  createdAt?: number;
}

interface RawPalisadeState {
  gameName?: string;
  players?: Iterable<RawPlayerBoxState> & {
    forEach?: (cb: (player: RawPlayerBoxState, key: string) => void) => void;
  };
  structures?: Iterable<RawStructureState> & {
    forEach?: (cb: (structure: RawStructureState, key: string) => void) => void;
  };
}

function buildStructuresSignature(structures: StructureSnapshot[]): string {
  return structures
    .map((s) => `${s.id}:${s.structureId}:${s.x}:${s.z}:${s.rotationY}`)
    .join('|');
}

function extractStructures(room: Room): StructureSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.structures) {
    return [];
  }

  const structures: StructureSnapshot[] = [];
  const collect = (item: RawStructureState, key: string): void => {
    const id = item.id || key;
    if (!id || !item.structureId) {
      return;
    }
    structures.push({
      id,
      structureId: item.structureId,
      x: typeof item.x === 'number' ? item.x : 0,
      y: typeof item.y === 'number' ? item.y : 0,
      z: typeof item.z === 'number' ? item.z : 0,
      rotationY: typeof item.rotationY === 'number' ? item.rotationY : 0,
      ownerSessionId: item.ownerSessionId || '',
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
    });
  };

  if (typeof rawState.structures.forEach === 'function') {
    rawState.structures.forEach(collect);
  } else {
    let idx = 0;
    for (const item of rawState.structures) {
      collect(item, item.id || String(idx));
      idx += 1;
    }
  }

  structures.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return structures;
}

function buildRosterSignature(gameName: string, players: RenderPlayerBox[]): string {
  const playerPart = players
    .map((p) => `${p.sessionId}:${p.name}:${p.color}:${p.isLocal ? '1' : '0'}`)
    .join('|');
  return `${gameName}::${playerPart}`;
}

function extractPlayers(room: Room): RenderPlayerBox[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.players) {
    return [];
  }

  const players: Array<RenderPlayerBox & { joinOrder: number }> = [];
  const collect = (player: RawPlayerBoxState, key: string): void => {
    const sessionId = player.sessionId || key;
    const action: PlayerAction = player.action === 'move' ? 'move' : 'idle';
    players.push({
      sessionId,
      name: player.name || 'Settler',
      color: player.color || '#2F855A',
      x: typeof player.x === 'number' ? player.x : 0,
      y: typeof player.y === 'number' ? player.y : 0.5,
      z: typeof player.z === 'number' ? player.z : 0,
      rotationY: typeof player.rotationY === 'number' ? player.rotationY : 0,
      vx: typeof player.vx === 'number' ? player.vx : 0,
      vz: typeof player.vz === 'number' ? player.vz : 0,
      action,
      lastInputSeq: typeof player.lastInputSeq === 'number' ? player.lastInputSeq : 0,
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
  structures: StructureSnapshot[];
  error: string;
  copied: boolean;
  resetCameraSeq: number;
  cameraMode: CameraModeId;
}

type GameRoomAction =
  | { type: 'CONNECT_STARTED' }
  | { type: 'STATE_SYNCED'; payload: { gameName: string; players: RenderPlayerBox[] } }
  | { type: 'STRUCTURES_SYNCED'; payload: StructureSnapshot[] }
  | { type: 'CONNECT_FAILED'; payload: string }
  | { type: 'SET_COPIED'; payload: boolean }
  | { type: 'CAMERA_RESET_REQUESTED' }
  | { type: 'CAMERA_MODE_CHANGED'; payload: CameraModeId };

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
    case 'STRUCTURES_SYNCED':
      return { ...state, structures: action.payload };
    case 'CONNECT_FAILED':
      return { ...state, status: 'error', error: action.payload };
    case 'SET_COPIED':
      return { ...state, copied: action.payload };
    case 'CAMERA_RESET_REQUESTED':
      return { ...state, resetCameraSeq: state.resetCameraSeq + 1 };
    case 'CAMERA_MODE_CHANGED':
      return { ...state, cameraMode: action.payload };
    default:
      return state;
  }
}

export function useGameRoom(roomId: string) {
  const navigate = useNavigate();
  const { playerName, consumeRoomIfMatches, setActiveRoom, leaveActiveRoom } = useGameSession();
  const [activeRoomRef, setActiveRoomRef] = useState<Room | null>(null);
  const [engineInstance, setEngineInstance] = useState<PalisadeEngine | null>(null);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const engineRef = useRef<PalisadeEngine | null>(null);
  const movementInputRef = useRef<KeyboardMovementInput | null>(null);
  const rosterSignatureRef = useRef('');
  const structuresSignatureRef = useRef('');
  const inputSeqRef = useRef(0);
  const lastSentYawRef = useRef(0);
  const lastSentHasAimRef = useRef(false);
  const lastSentMovingRef = useRef(false);

  const [state, dispatch] = useReducer(roomReducer, {
    status: 'connecting',
    gameName: 'Palisade Game',
    players: [],
    structures: [],
    error: '',
    copied: false,
    resetCameraSeq: 0,
    cameraMode: 'three-quarter',
  });

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/game/${encodeURIComponent(roomId)}`
      : `/game/${encodeURIComponent(roomId)}`;

  useEffect(() => {
    let cancelled = false;
    let joinedRoom: Room | null = null;
    rosterSignatureRef.current = '';
    structuresSignatureRef.current = '';

    const syncSnapshot = (room: Room, forceRosterSync: boolean): void => {
      const rawState = room.state as RawPalisadeState | undefined;
      const gameName = rawState?.gameName || 'Palisade Game';
      const players = extractPlayers(room);
      const structures = extractStructures(room);

      // Push continuous transforms directly to the 3D engine to avoid 20Hz React re-renders.
      engineRef.current?.setWorldState({ players });

      const nextStructuresSignature = buildStructuresSignature(structures);
      if (forceRosterSync || nextStructuresSignature !== structuresSignatureRef.current) {
        structuresSignatureRef.current = nextStructuresSignature;
        engineRef.current?.setStructures(structures);
        dispatch({ type: 'STRUCTURES_SYNCED', payload: structures });
      }

      const nextSignature = buildRosterSignature(gameName, players);
      if (forceRosterSync || nextSignature !== rosterSignatureRef.current) {
        rosterSignatureRef.current = nextSignature;
        dispatch({
          type: 'STATE_SYNCED',
          payload: { gameName, players },
        });
      }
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
        syncSnapshot(room, true);

        room.onStateChange(() => {
          if (!cancelled) {
            syncSnapshot(room, false);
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

  useEffect(() => {
    if (!activeRoomRef || state.status !== 'connected') {
      return;
    }

    const inputTracker = new KeyboardMovementInput();
    movementInputRef.current = inputTracker;
    const tickIntervalMs = Math.round(1000 / SIM_RATE_HZ);
    const tickSeconds = 1 / SIM_RATE_HZ;

    const sendMovementInput = (keys: MovementKeyState, dtSeconds: number): void => {
      const cameraYaw = engineRef.current?.getCameraYaw() ?? 0;
      const aimRotationY = engineRef.current?.getAimRotationY();
      const isMoving = keys.forward || keys.backward || keys.left || keys.right;
      inputSeqRef.current += 1;
      lastSentYawRef.current = cameraYaw;
      lastSentHasAimRef.current = aimRotationY !== undefined;
      lastSentMovingRef.current = isMoving;

      const payload: PlayerInputPayload = {
        forward: keys.forward,
        backward: keys.backward,
        left: keys.left,
        right: keys.right,
        cameraYaw,
        seq: inputSeqRef.current,
      };
      if (aimRotationY !== undefined) {
        payload.aimRotationY = aimRotationY;
      }

      activeRoomRef.send(PALISADE_MESSAGES.PLAYER_INPUT, payload);
      engineRef.current?.recordSentInput(payload, dtSeconds);
    };

    const unsubscribe = inputTracker.subscribe((keys) => {
      sendMovementInput(keys, tickSeconds);
    });

    const intervalId = window.setInterval(() => {
      const keys = inputTracker.getState();
      const isMoving = keys.forward || keys.backward || keys.left || keys.right;
      const currentYaw = engineRef.current?.getCameraYaw() ?? 0;
      const currentHasAim = engineRef.current?.getAimRotationY() !== undefined;
      const yawChanged = Math.abs(normalizeYaw(currentYaw - lastSentYawRef.current)) > 0.02;
      const aimModeChanged = currentHasAim !== lastSentHasAimRef.current;

      if (isMoving || lastSentMovingRef.current || yawChanged || aimModeChanged) {
        sendMovementInput(keys, tickSeconds);
      }
    }, tickIntervalMs);

    return () => {
      window.clearInterval(intervalId);
      unsubscribe();
      inputTracker.dispose();
      movementInputRef.current = null;
    };
  }, [activeRoomRef, state.status]);

  const handleEngineReady = useCallback((engine: PalisadeEngine | null): void => {
    engineRef.current = engine;
    setEngineInstance(engine);
  }, []);

  const handlePlaceStructures = useCallback(
    (placements: StructurePlacementInput[]): void => {
      if (!activeRoomRef || placements.length === 0) {
        return;
      }
      activeRoomRef.send(PALISADE_MESSAGES.PLACE_STRUCTURES, { placements });
    },
    [activeRoomRef]
  );

  const isConnected = Boolean(activeRoomRef) && state.status === 'connected';
  const buildMode = useBuildMode({
    catalog: CORE_STRUCTURES,
    structures: state.structures,
    engine: engineInstance,
    enabled: isConnected,
    onPlaceStructures: handlePlaceStructures,
  });

  const getMovementInput = useCallback((): MovementKeyState | null => {
    return movementInputRef.current?.getState() ?? null;
  }, []);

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

  const handleChangeCameraMode = useCallback((mode: CameraModeId): void => {
    // Switch synchronously inside the click gesture so OTS can acquire Pointer Lock.
    engineRef.current?.setCameraMode(mode);
    if (mode !== 'third-person') {
      setIsPointerLocked(false);
    }
    dispatch({ type: 'CAMERA_MODE_CHANGED', payload: mode });
  }, []);

  const handlePointerLockChange = useCallback((locked: boolean): void => {
    setIsPointerLocked(locked);
  }, []);

  return {
    state,
    roomId,
    shareUrl,
    isPointerLocked,
    isConnected,
    buildCatalog: CORE_STRUCTURES,
    buildMode,
    handleCopyShareLink,
    handleLeaveGame,
    handleResetCamera,
    handleChangeCameraMode,
    handlePointerLockChange,
    handleEngineReady,
    getMovementInput,
    handleBackToLobby: () => navigate('/game'),
  };
}
