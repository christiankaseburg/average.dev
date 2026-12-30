import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  MATCH_PRELOAD_ASSET_KEYS,
  PLAYER_BUILDABLE_STRUCTURES,
  TOWER_DEFENSE_BUILDABLE_STRUCTURES,
  buildMapColliders,
  getDefaultGameMapDefinition,
  getGameModeCapabilities,
  getMapDefinition,
  getRequiredMapAssetKeys,
  toPlayerBuildPayload,
  type CharacterBuildType,
  type GameModeId,
  type PlayerBoxSnapshot,
  type PlayerBuildPayload,
  type ResourceNodeSnapshot,
  type RoomPhase,
  type StructurePlacementInput,
  type StructureSnapshot,
  type WavePhase,
} from '@average.dev/palisade-shared';
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useAssetPreloader } from '../../../../assets/useAssetPreloader';
import { useBuildMode } from '../../../../components/builder/useBuildMode';
import { useObjectInteraction } from '../../../../components/interactions/useObjectInteraction';
import type { CameraModeId } from '../../../../engine/camera/CameraMode';
import type { RenderPlayerCharacter } from '../../../../engine/core/SceneLayer';
import { useGameSession } from '../../../../context/GameSessionContext';
import { useViewportController } from '../../../../context/ViewportContext';
import { sendCommand } from '../../../../network/protocolClient';
import {
  RoomBridge,
  buildRosterSignature,
  type RosterSyncPayload,
} from '../../../../network/RoomBridge';
import { getDefaultBuild } from '../../../../preferences/buildsStore';
import { isEditableTarget } from '../../../../utils/dom';
import { useNetworkMovement } from './hooks/useNetworkMovement';
import { useRoomChat } from './hooks/useRoomChat';
import { useRoomCombat } from './hooks/useRoomCombat';
import { useRoomConnection } from './hooks/useRoomConnection';
import { useRoomLobbyActions } from './hooks/useRoomLobbyActions';

export { buildRosterSignature };

type ConnectionStatus = 'connecting' | 'connected' | 'error';

interface GameRoomMetaState {
  status: ConnectionStatus;
  phase: RoomPhase;
  hostSessionId: string;
  mapId: string;
  gameMode: GameModeId;
  roundNumber: number;
  wavePhase: WavePhase;
  waveNumber: number;
  baseHp: number;
  gameName: string;
  players: RenderPlayerCharacter[];
  lobbyPlayers: PlayerBoxSnapshot[];
  structures: StructureSnapshot[];
  resources: ResourceNodeSnapshot[];
  error: string;
}

type GameRoomMetaAction =
  | { type: 'CONNECT_STARTED' }
  | { type: 'STATE_SYNCED'; payload: RosterSyncPayload }
  | {
      type: 'WAVE_PHASE_CHANGED';
      payload: { wavePhase: WavePhase; waveNumber: number; baseHp: number };
    }
  | { type: 'STRUCTURES_SYNCED'; payload: StructureSnapshot[] }
  | { type: 'RESOURCES_SYNCED'; payload: ResourceNodeSnapshot[] }
  | { type: 'CONNECT_FAILED'; payload: string };

const INITIAL_META_STATE: GameRoomMetaState = {
  status: 'connecting',
  phase: 'lobby',
  hostSessionId: '',
  mapId: DEFAULT_GAME_MAP_ID,
  gameMode: DEFAULT_GAME_MODE,
  roundNumber: 1,
  wavePhase: 'idle',
  waveNumber: 0,
  baseHp: 0,
  gameName: 'Palisade Outpost',
  players: [],
  lobbyPlayers: [],
  structures: [],
  resources: [],
  error: '',
};

function roomMetaReducer(
  state: GameRoomMetaState,
  action: GameRoomMetaAction
): GameRoomMetaState {
  switch (action.type) {
    case 'CONNECT_STARTED':
      return { ...INITIAL_META_STATE };
    case 'STATE_SYNCED':
      return {
        ...state,
        status: 'connected',
        gameName: action.payload.gameName,
        phase: action.payload.phase,
        hostSessionId: action.payload.hostSessionId,
        mapId: action.payload.mapId,
        gameMode: action.payload.gameMode,
        roundNumber: action.payload.roundNumber,
        players: action.payload.players,
        lobbyPlayers: action.payload.lobbyPlayers,
        error: '',
      };
    case 'STRUCTURES_SYNCED':
      return { ...state, structures: action.payload };
    case 'RESOURCES_SYNCED':
      return { ...state, resources: action.payload };
    case 'WAVE_PHASE_CHANGED':
      return {
        ...state,
        wavePhase: action.payload.wavePhase,
        waveNumber: action.payload.waveNumber,
        baseHp: action.payload.baseHp,
      };
    case 'CONNECT_FAILED':
      return { ...state, status: 'error', error: action.payload };
    default:
      return state;
  }
}

export interface UseGameRoomOptions {
  joinBuild?: PlayerBuildPayload;
  waitForJoinBuild?: boolean;
}

/**
 * Thin composition facade uniting RoomBridge, connection lifecycle, movement pump,
 * chat, lobby admin actions, combat, building, and interaction hooks.
 */
export function useGameRoom(roomId: string, options: UseGameRoomOptions = {}) {
  const effectiveJoinBuild = useMemo(
    () => options.joinBuild ?? toPlayerBuildPayload(getDefaultBuild()),
    [options.joinBuild]
  );
  const { playerName, getRoomIfMatches, setActiveRoom, leaveActiveRoom } =
    useGameSession();
  const viewport = useViewportController({ localSimulationMode: 'networked' });
  const {
    dispatch: dispatchViewport,
    engineRef: viewportEngineRef,
    recordSentInput: recordViewportSentInput,
  } = viewport;

  const [meta, dispatch] = useReducer(roomMetaReducer, INITIAL_META_STATE);
  const [activeRoomRef, setActiveRoomRef] = useState<Room | null>(null);
  const [isPauseOpen, setIsPauseOpen] = useState(false);
  const isPauseOpenRef = useRef(false);
  isPauseOpenRef.current = isPauseOpen;
  const intentionalLeaveRef = useRef(false);
  const bridge = useMemo(() => new RoomBridge(), []);

  const chat = useRoomChat(activeRoomRef);
  const { resetChat, addChatMessage, pushLocalChatWarning } = chat;

  const activeMap = useMemo(
    () => getMapDefinition(meta.mapId) ?? getDefaultGameMapDefinition(),
    [meta.mapId]
  );
  const mapCollision = useMemo(() => buildMapColliders(activeMap), [activeMap]);
  const modeCapabilities = useMemo(
    () => getGameModeCapabilities(meta.gameMode),
    [meta.gameMode]
  );
  const preloadAssetKeys = useMemo(
    () => Array.from(new Set([...MATCH_PRELOAD_ASSET_KEYS, ...getRequiredMapAssetKeys(activeMap)])),
    [activeMap]
  );
  const preload = useAssetPreloader(preloadAssetKeys, meta.phase === 'playing');

  const localPlayer = meta.lobbyPlayers.find(
    (player) => player.sessionId === activeRoomRef?.sessionId
  );
  const localBuildType: CharacterBuildType = localPlayer?.buildType ?? 'regular';
  const localPlayerName = localPlayer?.name || playerName.trim() || 'Settler';
  const isConnected = Boolean(activeRoomRef) && meta.status === 'connected';
  const isAssetsReady = preload.status === 'ready';
  const isPlaying = meta.phase === 'playing';
  const isLocalAlive = localPlayer?.alive ?? true;
  const isLocalSpectating = Boolean(localPlayer?.spectating);
  const isDuelCountdown = useSyncExternalStore(
    bridge.subscribeDuel,
    () => bridge.getDuelSnapshot().duelPhase === 'countdown',
    () => false
  );
  const tdSnapshot = useSyncExternalStore(
    bridge.subscribeTowerDefense,
    bridge.getTowerDefenseSnapshot,
    bridge.getTowerDefenseSnapshot
  );
  const isTowerDefense = meta.gameMode === 'tower_defense';
  const localTdPlayer = isTowerDefense
    ? tdSnapshot.players.find((p) => p.sessionId === activeRoomRef?.sessionId)
    : undefined;
  const localSectorBounds =
    isTowerDefense && localTdPlayer && localTdPlayer.sectorIndex >= 0
      ? (activeMap.sectors?.find(
          (s) => s.sectorIndex === localTdPlayer.sectorIndex
        )?.buildBounds ?? null)
      : null;
  const buildCatalog = isTowerDefense
    ? TOWER_DEFENSE_BUILDABLE_STRUCTURES
    : PLAYER_BUILDABLE_STRUCTURES;
  const isControlsLocked = meta.gameMode === 'duel' && isPlaying && isDuelCountdown;
  const needsBuildChoice =
    modeCapabilities.requireClassSelection &&
    meta.status === 'connected' &&
    isPlaying &&
    Boolean(localPlayer) &&
    !localPlayer!.hasChosenBuild;
  const activeWavePhase = isTowerDefense ? tdSnapshot.wavePhase : meta.wavePhase;
  const waveEnded =
    modeCapabilities.hasWaves &&
    (activeWavePhase === 'victory' || activeWavePhase === 'defeat');
  const showDowned =
    meta.gameMode !== 'duel' &&
    !waveEnded &&
    meta.status === 'connected' &&
    isPlaying &&
    Boolean(localPlayer?.hasChosenBuild) &&
    !isLocalAlive &&
    (localPlayer?.hp ?? 0) <= 0;

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `/game/${roomId}`;
    }
    return `${window.location.origin}/game/${roomId}`;
  }, [roomId]);

  const handlePlaceStructures = useCallback(
    (placements: StructurePlacementInput[]): void => {
      if (!activeRoomRef || placements.length === 0) {
        return;
      }
      sendCommand(activeRoomRef, CLIENT_COMMANDS.BUILD_PLACE, { placements });
    },
    [activeRoomRef]
  );

  const handleRemoveStructure = useCallback(
    (structureId: string): void => {
      if (!activeRoomRef || !structureId) {
        return;
      }
      sendCommand(activeRoomRef, CLIENT_COMMANDS.BUILD_REMOVE, { structureId });
    },
    [activeRoomRef]
  );

  const handleRemoveStructuresBatch = useCallback(
    (structureIds: string[]): void => {
      if (!activeRoomRef || structureIds.length === 0) {
        return;
      }
      sendCommand(activeRoomRef, CLIENT_COMMANDS.BUILD_REMOVE_BATCH, {
        structureIds,
      });
    },
    [activeRoomRef]
  );

  const handleUpgradeStructures = useCallback(
    (structureIds: string[]): void => {
      if (!activeRoomRef || structureIds.length === 0) {
        return;
      }
      sendCommand(activeRoomRef, CLIENT_COMMANDS.BUILD_UPGRADE, {
        structureIds,
      });
    },
    [activeRoomRef]
  );

  const buildMode = useBuildMode({
    catalog: buildCatalog,
    structures: meta.structures,
    engine: viewport.engine,
    localSessionId: activeRoomRef?.sessionId ?? null,
    mapSize: activeMap.playableSize,
    blockedRanges: mapCollision.buildBlockerRanges,
    buildBoundsRect: localSectorBounds,
    availableGold: isTowerDefense ? (localTdPlayer?.gold ?? 0) : null,
    enabled:
      modeCapabilities.allowBuilding &&
      isConnected &&
      isAssetsReady &&
      isPlaying &&
      isLocalAlive &&
      !needsBuildChoice &&
      !isPauseOpen &&
      !waveEnded,
    onPlaceStructures: handlePlaceStructures,
    onRemoveStructure: handleRemoveStructure,
    onRemoveStructures: handleRemoveStructuresBatch,
    onUpgradeStructures: handleUpgradeStructures,
    onPlacementBlocked: pushLocalChatWarning,
  });

  const combat = useRoomCombat({
    activeRoom: activeRoomRef,
    engine: viewport.engine,
    localBuildType,
    specialSkillId: localPlayer?.specialSkillId ?? null,
    canAttack:
      isConnected &&
      isAssetsReady &&
      isPlaying &&
      isLocalAlive &&
      !isLocalSpectating &&
      !isControlsLocked &&
      !needsBuildChoice &&
      !isPauseOpen &&
      !waveEnded,
    isBuildMode: buildMode.isBuildMode,
    isPlaying,
    isLocalAlive,
    needsBuildChoice,
  });

  const setLocalWeaponIdRef = useRef(combat.setLocalWeaponId);
  setLocalWeaponIdRef.current = combat.setLocalWeaponId;

  const handleRosterSynced = useCallback(
    (payload: RosterSyncPayload): void => {
      const localSnap = payload.lobbyPlayers.find(
        (p) => p.sessionId === activeRoomRef?.sessionId
      );
      if (localSnap?.weaponId) {
        setLocalWeaponIdRef.current(localSnap.weaponId);
      }
      dispatch({ type: 'STATE_SYNCED', payload });
    },
    [activeRoomRef]
  );

  useRoomConnection({
    roomId,
    playerName,
    joinBuild: effectiveJoinBuild,
    waitForJoinBuild: Boolean(options.waitForJoinBuild),
    bridge,
    getRoomIfMatches,
    setActiveRoom,
    setActiveRoomRef,
    dispatchViewport,
    onConnectStarted: () => {
      resetChat();
      dispatch({ type: 'CONNECT_STARTED' });
    },
    onConnectFailed: (message) => dispatch({ type: 'CONNECT_FAILED', payload: message }),
    onRosterSynced: handleRosterSynced,
    onStructuresSynced: (structures) =>
      dispatch({ type: 'STRUCTURES_SYNCED', payload: structures }),
    onResourcesSynced: (resources) =>
      dispatch({ type: 'RESOURCES_SYNCED', payload: resources }),
    onWavePhaseChanged: (wavePhase, waveNumber, baseHp) =>
      dispatch({
        type: 'WAVE_PHASE_CHANGED',
        payload: { wavePhase, waveNumber, baseHp },
      }),
    onChatMessage: addChatMessage,
    onWarning: pushLocalChatWarning,
    onLocalSkillCooldown: combat.triggerSkillCooldown,
    intentionalLeaveRef,
  });

  const movement = useNetworkMovement({
    activeRoom: activeRoomRef,
    active: isConnected && isPlaying && isAssetsReady,
    isPauseOpenRef,
    viewportEngineRef,
    recordSentInput: recordViewportSentInput,
    canJump:
      isPlaying &&
      isLocalAlive &&
      !isLocalSpectating &&
      !isControlsLocked &&
      !needsBuildChoice &&
      !isPauseOpen &&
      !waveEnded,
  });

  useEffect(() => {
    dispatchViewport({
      type: 'controls/lockSet',
      reason: 'duel_countdown',
      locked: isControlsLocked,
      scopes: ['movement', 'actions'],
    });
    return () => {
      dispatchViewport({
        type: 'controls/lockSet',
        reason: 'duel_countdown',
        locked: false,
      });
    };
  }, [dispatchViewport, isControlsLocked]);

  useEffect(() => {
    dispatchViewport({ type: 'build/inputModeChanged', active: buildMode.isBuildMode });
  }, [buildMode.isBuildMode, dispatchViewport]);

  const handleObjectInteract = useCallback(
    (objectId: string): void => {
      if (!activeRoomRef || !objectId) {
        return;
      }
      sendCommand(activeRoomRef, CLIENT_COMMANDS.OBJECT_INTERACT, {
        objectId,
        kind: 'structure',
      });
    },
    [activeRoomRef]
  );

  const interaction = useObjectInteraction({
    engine: viewport.engine,
    structures: meta.structures,
    enabled:
      modeCapabilities.allowBuilding &&
      isConnected &&
      isAssetsReady &&
      isPlaying &&
      isLocalAlive &&
      !needsBuildChoice &&
      !isPauseOpen &&
      !waveEnded,
    isBuildMode: buildMode.isBuildMode,
    onInteract: handleObjectInteract,
  });

  const lobbyActions = useRoomLobbyActions({
    activeRoom: activeRoomRef,
    shareUrl,
    leaveActiveRoom,
    setActiveRoomRef,
    setIsPauseOpen,
    intentionalLeaveRef,
  });

  useEffect(() => {
    if (!isPlaying && isPauseOpen) {
      setIsPauseOpen(false);
    }
  }, [isPauseOpen, isPlaying]);

  useEffect(() => {
    dispatchViewport({
      type: 'ui/inputSuspendedSet',
      suspended: isPauseOpen || showDowned || needsBuildChoice || waveEnded,
    });
  }, [dispatchViewport, isPauseOpen, needsBuildChoice, showDowned, waveEnded]);

  useEffect(() => {
    if (!isPlaying || isPauseOpen || typeof window === 'undefined') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        event.key !== 'Escape' ||
        event.repeat ||
        event.defaultPrevented ||
        isEditableTarget(event.target) ||
        buildMode.isBuildMode ||
        needsBuildChoice ||
        showDowned ||
        waveEnded
      ) {
        return;
      }
      event.preventDefault();
      setIsPauseOpen(true);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    buildMode.isBuildMode,
    isPauseOpen,
    isPlaying,
    needsBuildChoice,
    showDowned,
    waveEnded,
  ]);

  const handleOpenPauseMenu = useCallback((): void => {
    if (!isPlaying || needsBuildChoice || showDowned || waveEnded) {
      return;
    }
    setIsPauseOpen(true);
  }, [isPlaying, needsBuildChoice, showDowned, waveEnded]);

  const handleResumeGame = useCallback((): void => {
    setIsPauseOpen(false);
  }, []);

  const handleResetCamera = useCallback((): void => {
    dispatchViewport({ type: 'camera/reset' });
  }, [dispatchViewport]);

  const handleChangeCameraMode = useCallback(
    (mode: CameraModeId): void => {
      dispatchViewport({ type: 'camera/modeSet', mode });
    },
    [dispatchViewport]
  );

  const isLeader =
    Boolean(activeRoomRef?.sessionId) && activeRoomRef?.sessionId === meta.hostSessionId;

  const state = useMemo(
    () => ({
      ...meta,
      chatMessages: chat.chatMessages,
      chatFilter: chat.chatFilter,
      isChatOpen: chat.isChatOpen,
      unreadChatCount: chat.unreadChatCount,
      notice: chat.notice,
      copied: lobbyActions.copied,
    }),
    [
      chat.chatFilter,
      chat.chatMessages,
      chat.isChatOpen,
      chat.notice,
      chat.unreadChatCount,
      lobbyActions.copied,
      meta,
    ]
  );

  return {
    bridge,
    state,
    activeMap,
    modeCapabilities,
    roomId,
    shareUrl,
    localPlayer,
    localSessionId: activeRoomRef?.sessionId ?? '',
    localBuildType,
    localPlayerName,
    localWeaponId: combat.localWeaponId,
    localWeaponStyle: combat.localWeaponStyle,
    skillCooldownRemaining: combat.skillCooldownRemaining,
    needsBuildChoice,
    isLocalSpectating,
    isControlsLocked,
    isPauseOpen,
    waveEnded,
    showDowned,
    isLeader,
    viewport,
    preload,
    isConnected,
    buildCatalog,
    buildMode,
    tdSnapshot,
    localTdPlayer,
    isTowerDefense,
    handleRemoveStructuresBatch,
    handleUpgradeStructures,
    interaction,
    getMovementInput: movement.getMovementInput,
    handleTouchMoveChange: movement.handleTouchMoveChange,
    handleJump: movement.handleJump,
    handleSelectWeapon: combat.handleSelectWeapon,
    handleCastSkill: combat.handleCastSkill,
    handleRespawn: combat.handleRespawn,
    handleSendChatMessage: chat.handleSendChatMessage,
    handleToggleChat: chat.handleToggleChat,
    handleChangeChatFilter: chat.handleChangeChatFilter,
    handleObjectInteract,
    handleOpenPauseMenu,
    handleResumeGame,
    handleResetCamera,
    handleChangeCameraMode,
    handleBackToLobby: () => void lobbyActions.handleLeaveGame(),
    ...lobbyActions,
  };
}
