import { useCallback, useEffect, useReducer, useRef, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ALL_EQUIPMENT_SLOTS,
  COMBAT_CONSTANTS,
  GAME_CONSTANTS,
  MESSAGE_TYPES,
  createDefaultLoadout,
  hasLootableGear,
  type ArenaItemKind,
  type ArenaItemSnapshot,
  type AttackPayload,
  type ChatMessagePayload,
  type DropItemPayload,
  type EquipLoadoutPayload,
  type EquipmentLoadout,
  type EquipmentSlot,
  type GearSlotId,
  type InventoryItem,
  type LootPlayerPayload,
  type MatchPhase,
  type PickupVisualType,
  type PlaceStructurePayload,
  type PlacedStructureSnapshot,
  type PlayerInputPayload,
  type PlayerSnapshot,
  type ProjectileKind,
  type ProjectileSnapshot,
  type RemoveStructurePayload,
  type SetReadyPayload,
  type UpdateStructurePayload,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import {
  persistPlayerName,
  useGameSession,
} from '../context/GameSessionContext';
import { joinLobbyById } from '../network/colyseusClient';

interface RawInventoryItemState {
  id?: string;
  kind?: ArenaItemKind;
  label?: string;
  weapon?: string;
  slot?: string;
  visualType?: string;
}

interface RawPlayerState {
  sessionId?: string;
  name?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  health?: number;
  maxHealth?: number;
  kills?: number;
  isAlive?: boolean;
  weapon?: WeaponType;
  action?: PlayerSnapshot['action'];
  attackSeq?: number;
  isHost?: boolean;
  isReady?: boolean;
  assetsLoaded?: boolean;
  equipment?: Partial<EquipmentLoadout>;
  inventory?: Iterable<RawInventoryItemState>;
}

interface RawArenaItemState {
  id?: string;
  kind?: ArenaItemKind;
  label?: string;
  weapon?: string;
  slot?: string;
  visualType?: string;
  x?: number;
  z?: number;
}

interface RawProjectileState {
  id?: string;
  ownerSessionId?: string;
  kind?: ProjectileKind;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
}

interface RawPlacedStructureState {
  id?: string;
  buildableId?: string;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  ownerSessionId?: string;
  createdAt?: number;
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
  countdownSeconds?: number;
  hostSessionId?: string;
  winnerSessionId?: string;
  maxPlayers?: number;
  arenaSize?: number;
  players?: Map<string, RawPlayerState> | Record<string, RawPlayerState>;
  items?: Map<string, RawArenaItemState> | Record<string, RawArenaItemState>;
  projectiles?: Map<string, RawProjectileState> | Record<string, RawProjectileState>;
  structures?: Map<string, RawPlacedStructureState> | Record<string, RawPlacedStructureState>;
  messages?: Iterable<RawChatMessageState>;
}

interface RoomSnapshotState {
  lobbyName: string;
  phase: MatchPhase;
  countdownSeconds: number;
  hostSessionId: string;
  winnerSessionId: string;
  maxPlayers: number;
  arenaSize: number;
  players: PlayerSnapshot[];
  items: ArenaItemSnapshot[];
  nearbyPickup: ArenaItemSnapshot | null;
  nearbyLootablePlayer: PlayerSnapshot | null;
  projectiles: ProjectileSnapshot[];
  structures: PlacedStructureSnapshot[];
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
  countdownSeconds: 0,
  hostSessionId: '',
  winnerSessionId: '',
  maxPlayers: GAME_CONSTANTS.MAX_PLAYERS_DEFAULT,
  arenaSize: GAME_CONSTANTS.ARENA_SIZE,
  players: [],
  items: [],
  nearbyPickup: null,
  nearbyLootablePlayer: null,
  projectiles: [],
  structures: [],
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

function extractEquipment(raw: Partial<EquipmentLoadout> | undefined): EquipmentLoadout {
  if (!raw) return createDefaultLoadout();
  return {
    hood: Boolean(raw.hood),
    shirt: Boolean(raw.shirt),
    pants: Boolean(raw.pants),
    shoes: Boolean(raw.shoes),
    belt: Boolean(raw.belt),
    shoulderArmor: Boolean(raw.shoulderArmor),
    armArmor: Boolean(raw.armArmor),
    armGuard: Boolean(raw.armGuard),
    kneeGuard: Boolean(raw.kneeGuard),
    shinCloth: Boolean(raw.shinCloth),
  };
}

function extractInventory(raw: Iterable<RawInventoryItemState> | undefined): InventoryItem[] {
  if (!raw) return [];
  const items: InventoryItem[] = [];
  for (const entry of raw) {
    if (!entry) continue;
    items.push({
      id: entry.id ?? `inv-${items.length}`,
      kind: entry.kind ?? 'weapon',
      label: entry.label ?? 'Item',
      weapon: entry.weapon ? (entry.weapon as WeaponType) : undefined,
      slot: entry.slot ? (entry.slot as EquipmentSlot) : undefined,
      visualType: (entry.visualType === 'orb' ? 'orb' : 'model') as PickupVisualType,
    });
  }
  return items;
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
      kills: p.kills ?? 0,
      isAlive: p.isAlive ?? true,
      weapon: p.weapon ?? 'unarmed',
      action: p.action ?? 'idle',
      attackSeq: p.attackSeq ?? 0,
      isHost: Boolean(p.isHost),
      isReady: Boolean(p.isReady),
      assetsLoaded: Boolean(p.assetsLoaded),
      equipment: extractEquipment(p.equipment),
      inventory: extractInventory(p.inventory),
    }))
    .sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function extractItems(rawItems: RawBattleRoyaleState['items']): ArenaItemSnapshot[] {
  if (!rawItems) return [];
  const entries: RawArenaItemState[] = [];

  if (typeof (rawItems as Map<string, RawArenaItemState>).forEach === 'function') {
    (rawItems as Map<string, RawArenaItemState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawItems)) {
      if (value) entries.push(value);
    }
  }

  return entries.map((item) => ({
    id: item.id ?? '',
    kind: item.kind ?? 'weapon',
    label: item.label ?? 'Item',
    weapon: item.weapon ? (item.weapon as WeaponType) : undefined,
    slot: item.slot ? (item.slot as EquipmentSlot) : undefined,
    visualType: (item.visualType === 'orb' ? 'orb' : 'model') as PickupVisualType,
    x: item.x ?? 0,
    z: item.z ?? 0,
  }));
}

function extractProjectiles(
  rawProjectiles: RawBattleRoyaleState['projectiles']
): ProjectileSnapshot[] {
  if (!rawProjectiles) return [];
  const entries: RawProjectileState[] = [];

  if (typeof (rawProjectiles as Map<string, RawProjectileState>).forEach === 'function') {
    (rawProjectiles as Map<string, RawProjectileState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawProjectiles)) {
      if (value) entries.push(value);
    }
  }

  return entries.map((proj) => ({
    id: proj.id ?? '',
    ownerSessionId: proj.ownerSessionId ?? '',
    kind: proj.kind ?? 'arrow',
    x: proj.x ?? 0,
    y: proj.y ?? 1.35,
    z: proj.z ?? 0,
    rotationY: proj.rotationY ?? 0,
  }));
}

function extractStructures(
  rawStructures: RawBattleRoyaleState['structures']
): PlacedStructureSnapshot[] {
  if (!rawStructures) return [];
  const entries: RawPlacedStructureState[] = [];

  if (typeof (rawStructures as Map<string, RawPlacedStructureState>).forEach === 'function') {
    (rawStructures as Map<string, RawPlacedStructureState>).forEach((value) => {
      if (value) entries.push(value);
    });
  } else {
    for (const value of Object.values(rawStructures)) {
      if (value) entries.push(value);
    }
  }

  return entries
    .map((s) => ({
      id: s.id ?? '',
      buildableId: s.buildableId ?? '',
      x: s.x ?? 0,
      y: s.y ?? 0,
      z: s.z ?? 0,
      rotationY: s.rotationY ?? 0,
      ownerSessionId: s.ownerSessionId ?? '',
      createdAt: s.createdAt ?? 0,
    }))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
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

function computeEquipMask(eq: EquipmentLoadout): string {
  let mask = '';
  for (const slot of ALL_EQUIPMENT_SLOTS) {
    mask += eq[slot] ? '1' : '0';
  }
  return mask;
}

function findClosestPickup(
  localPlayer: PlayerSnapshot | undefined,
  items: ArenaItemSnapshot[]
): ArenaItemSnapshot | null {
  if (!localPlayer || !localPlayer.isAlive) return null;
  let closest: ArenaItemSnapshot | null = null;
  let closestDist: number = COMBAT_CONSTANTS.PICKUP_RADIUS;

  for (const item of items) {
    const dist = Math.hypot(item.x - localPlayer.x, item.z - localPlayer.z);
    if (dist <= closestDist) {
      closest = item;
      closestDist = dist;
    }
  }
  return closest;
}

function findClosestLootablePlayer(
  localPlayer: PlayerSnapshot | undefined,
  players: PlayerSnapshot[]
): PlayerSnapshot | null {
  if (!localPlayer || !localPlayer.isAlive) return null;
  let closestWithLoot: PlayerSnapshot | null = null;
  let closestWithLootDist: number = COMBAT_CONSTANTS.LOOT_CORPSE_RADIUS;
  let closestEmpty: PlayerSnapshot | null = null;
  let closestEmptyDist: number = COMBAT_CONSTANTS.LOOT_CORPSE_RADIUS;

  for (const candidate of players) {
    if (candidate.isAlive || candidate.sessionId === localPlayer.sessionId) continue;
    const dist = Math.hypot(candidate.x - localPlayer.x, candidate.z - localPlayer.z);
    if (dist > COMBAT_CONSTANTS.LOOT_CORPSE_RADIUS) continue;

    if (hasLootableGear(candidate)) {
      if (dist <= closestWithLootDist) {
        closestWithLoot = candidate;
        closestWithLootDist = dist;
      }
    } else if (dist <= closestEmptyDist) {
      closestEmpty = candidate;
      closestEmptyDist = dist;
    }
  }

  return closestWithLoot ?? closestEmpty;
}

function computeHudSignature(
  lobbyName: string,
  phase: MatchPhase,
  countdownSeconds: number,
  hostSessionId: string,
  winnerSessionId: string,
  maxPlayers: number,
  arenaSize: number,
  players: PlayerSnapshot[],
  items: ArenaItemSnapshot[],
  nearbyPickupId: string,
  nearbyLootSessionId: string,
  projectiles: ProjectileSnapshot[],
  structures: PlacedStructureSnapshot[],
  messages: ChatMessagePayload[]
): string {
  const rosterSig = players
    .map(
      (p) =>
        `${p.sessionId}:${p.name}:${p.isHost ? 1 : 0}:${p.isReady ? 1 : 0}:${p.assetsLoaded ? 1 : 0}:${p.health}:${p.isAlive ? 1 : 0}:${p.kills}:${p.weapon}:${computeEquipMask(p.equipment)}:${p.inventory.map((i) => i.id).join('+')}`
    )
    .join(',');
  const itemsSig = items.map((i) => i.id).sort().join(',');
  const projSig = projectiles.map((p) => p.id).sort().join(',');
  const structSig = structures
    .map((s) => `${s.id}:${s.x.toFixed(2)}:${s.z.toFixed(2)}:${s.rotationY.toFixed(3)}`)
    .join(',');
  const lastMsgId = messages.length > 0 ? messages[messages.length - 1].id : '';
  return `${lobbyName}|${phase}|${countdownSeconds}|${hostSessionId}|${winnerSessionId}|${maxPlayers}|${arenaSize}|${rosterSig}|${itemsSig}|${nearbyPickupId}|${nearbyLootSessionId}|${projSig}|${structSig}|${messages.length}:${lastMsgId}`;
}

export interface UseGameRoomResult extends RoomSnapshotState {
  roomId: string;
  localSessionId: string;
  localPlayer: PlayerSnapshot | null;
  isHost: boolean;
  isConnected: boolean;
  savedPlayerName: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  projectilesRef: RefObject<Map<string, ProjectileSnapshot>>;
  sendChatMessage: (text: string) => void;
  sendPlayerInput: (input: PlayerInputPayload) => void;
  setReadyState: (payload: SetReadyPayload) => void;
  equipLoadout: (payload: EquipLoadoutPayload) => void;
  equipFromInventory: (itemId: string) => void;
  unequipSlot: (slot: GearSlotId) => void;
  dropItem: (payload: DropItemPayload) => void;
  pickupItem: (itemId?: string) => void;
  lootPlayer: (payload: LootPlayerPayload) => void;
  sendAttack: (payload?: AttackPayload) => void;
  placeStructure: (payload: PlaceStructurePayload) => void;
  updateStructure: (payload: UpdateStructurePayload) => void;
  removeStructure: (payload: RemoveStructurePayload) => void;
  clearStructures: () => void;
  startMatch: () => void;
  resetMatch: () => void;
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
  const projectilesRef = useRef<Map<string, ProjectileSnapshot>>(new Map());
  const hudSignatureRef = useRef('');

  const roomId = roomIdParam ?? '';
  const activeRoom =
    session.activeRoom && (!roomId || session.activeRoom.roomId === roomId)
      ? session.activeRoom
      : null;

  useEffect(() => {
    if (!activeRoom) {
      playersRef.current = new Map();
      projectilesRef.current = new Map();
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

      const projectiles = extractProjectiles(rawState.projectiles);
      const nextProjMap = new Map<string, ProjectileSnapshot>();
      for (const proj of projectiles) {
        nextProjMap.set(proj.id, proj);
      }
      projectilesRef.current = nextProjMap;

      const lobbyName = rawState.lobbyName ?? 'Barrowfolk Arena';
      const phase = rawState.phase ?? 'lobby';
      const countdownSeconds = rawState.countdownSeconds ?? 0;
      const hostSessionId = rawState.hostSessionId ?? '';
      const winnerSessionId = rawState.winnerSessionId ?? '';
      const maxPlayers = rawState.maxPlayers ?? GAME_CONSTANTS.MAX_PLAYERS_DEFAULT;
      const arenaSize = rawState.arenaSize ?? GAME_CONSTANTS.ARENA_SIZE;
      const items = extractItems(rawState.items);
      const structures = extractStructures(rawState.structures);
      const messages = extractMessages(rawState.messages);
      const localSnapshot = nextPlayersMap.get(activeRoom.sessionId);
      const nearbyPickup =
        phase === 'playing' ? findClosestPickup(localSnapshot, items) : null;
      const nearbyLootablePlayer =
        phase === 'playing' || phase === 'ended'
          ? findClosestLootablePlayer(localSnapshot, players)
          : null;

      // Avoid re-rendering React HUD on position-only 30Hz movement/arrow ticks.
      const nextSignature = computeHudSignature(
        lobbyName,
        phase,
        countdownSeconds,
        hostSessionId,
        winnerSessionId,
        maxPlayers,
        arenaSize,
        players,
        items,
        nearbyPickup?.id ?? '',
        nearbyLootablePlayer?.sessionId ?? '',
        projectiles,
        structures,
        messages
      );
      if (nextSignature === hudSignatureRef.current) return;
      hudSignatureRef.current = nextSignature;

      dispatch({
        type: 'STATE_SYNCED',
        payload: {
          lobbyName,
          phase,
          countdownSeconds,
          hostSessionId,
          winnerSessionId,
          maxPlayers,
          arenaSize,
          players,
          items,
          nearbyPickup,
          nearbyLootablePlayer,
          projectiles,
          structures,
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

  const setReadyState = useCallback(
    (payload: SetReadyPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.SET_READY, payload);
    },
    [activeRoom]
  );

  const equipLoadout = useCallback(
    (payload: EquipLoadoutPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.EQUIP_LOADOUT, payload);
    },
    [activeRoom]
  );

  const equipFromInventory = useCallback(
    (itemId: string) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.EQUIP_FROM_INVENTORY, { itemId });
    },
    [activeRoom]
  );

  const unequipSlot = useCallback(
    (slot: GearSlotId) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.UNEQUIP_SLOT, { slot });
    },
    [activeRoom]
  );

  const dropItem = useCallback(
    (payload: DropItemPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.DROP_ITEM, payload);
    },
    [activeRoom]
  );

  const pickupItem = useCallback(
    (itemId?: string) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.PICKUP_ITEM, itemId ? { itemId } : {});
    },
    [activeRoom]
  );

  const lootPlayer = useCallback(
    (payload: LootPlayerPayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.LOOT_PLAYER, payload);
    },
    [activeRoom]
  );

  const sendAttack = useCallback(
    (payload: AttackPayload = { phase: 'start' }) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.ATTACK, payload);
    },
    [activeRoom]
  );

  const placeStructure = useCallback(
    (payload: PlaceStructurePayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.PLACE_STRUCTURE, payload);
    },
    [activeRoom]
  );

  const updateStructure = useCallback(
    (payload: UpdateStructurePayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.UPDATE_STRUCTURE, payload);
    },
    [activeRoom]
  );

  const removeStructure = useCallback(
    (payload: RemoveStructurePayload) => {
      if (!activeRoom) return;
      activeRoom.send(MESSAGE_TYPES.REMOVE_STRUCTURE, payload);
    },
    [activeRoom]
  );

  const clearStructures = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.CLEAR_STRUCTURES);
  }, [activeRoom]);

  const startMatch = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.START_MATCH);
  }, [activeRoom]);

  const resetMatch = useCallback(() => {
    if (!activeRoom) return;
    activeRoom.send(MESSAGE_TYPES.RESET_MATCH);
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
  const localPlayer =
    state.players.find((p) => p.sessionId === localSessionId) ?? null;

  return {
    ...state,
    roomId,
    localSessionId,
    localPlayer,
    isHost: Boolean(localSessionId && localSessionId === state.hostSessionId),
    isConnected: Boolean(activeRoom),
    savedPlayerName: session.playerName,
    playersRef,
    projectilesRef,
    sendChatMessage,
    sendPlayerInput,
    setReadyState,
    equipLoadout,
    equipFromInventory,
    unequipSlot,
    dropItem,
    pickupItem,
    lootPlayer,
    sendAttack,
    placeStructure,
    updateStructure,
    removeStructure,
    clearStructures,
    startMatch,
    resetMatch,
    leaveRoom,
    rejoinWithName,
    backToLobbies,
  };
}
