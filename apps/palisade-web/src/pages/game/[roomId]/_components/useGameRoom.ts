import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  MATCH_PRELOAD_ASSET_KEYS,
  MAX_CHAT_HISTORY,
  PLAYER_BUILDABLE_STRUCTURES,
  PLAYER_MAX_HP,
  SERVER_EVENTS,
  SIM_RATE_HZ,
  buildMapColliders,
  getDefaultGameMapDefinition,
  getDefaultProjectileIdForStyle,
  getMapDefinition,
  getRequiredMapAssetKeys,
  isCharacterBuildType,
  isConnectionQuality,
  isGameModeId,
  isWeaponStyle,
  normalizeYaw,
  sanitizeChatSendPayload,
  sanitizeProjectileIdForStyle,
  sanitizeWeaponStyleForBuild,
  type BuildRejectedEventPayload,
  type CharacterBuildType,
  type ChatMessageEventPayload,
  type CombatHitEventPayload,
  type ConnectionQuality,
  type GameModeId,
  type LobbyKickedEventPayload,
  type LobbyDisbandedEventPayload,
  type LobbyUpdateSettingsPayload,
  type NpcAction,
  type NpcAttackEventPayload,
  type NpcCombatSnapshot,
  type NpcRole,
  type NpcSpecialAttackEventPayload,
  type PlayerAction,
  type PlayerAttackEventPayload,
  type PlayerBoxSnapshot,
  type PlayerInputPayload,
  type PlayerPingEventPayload,
  type ProjectileSnapshot,
  type ResourceNodeSnapshot,
  type RoomPhase,
  type StructureDestroyedEventPayload,
  type StructureHitEventPayload,
  type StructurePlacementInput,
  type StructureSnapshot,
  type WavePhase,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAssetPreloader } from '../../../../assets/useAssetPreloader';
import { useBuildMode } from '../../../../components/builder/useBuildMode';
import { useAttackInput, type AttackAimInfo } from '../../../../components/combat/useAttackInput';
import { useObjectInteraction } from '../../../../components/interactions/useObjectInteraction';
import type { ChatFilter } from '../../../../components/chat/ChatBox';
import type { CameraModeId } from '../../../../engine/camera/CameraMode';
import type { RenderPlayerCharacter } from '../../../../engine/core/SceneLayer';
import {
  KeyboardMovementInput,
  type MovementKeyState,
} from '../../../../engine/input/KeyboardMovementInput';
import { useGameSession } from '../../../../context/GameSessionContext';
import { usePalisadeViewportController } from '../../../../context/PalisadeViewportContext';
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
  weaponStyle?: string;
  hp?: number;
  maxHp?: number;
  alive?: boolean;
  buildType?: string;
  ready?: boolean;
  hasChosenBuild?: boolean;
  selectedProjectileId?: string;
  pingMs?: number;
  connectionQuality?: string;
  lastInputSeq?: number;
  joinOrder?: number;
  connected?: boolean;
}

interface RawProjectileState {
  id?: string;
  definitionId?: string;
  ownerId?: string;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  createdAtMs?: number;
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
  hp?: number;
  maxHp?: number;
  interactionState?: string;
}

interface RawNpcState {
  id?: string;
  name?: string;
  kind?: string;
  archetypeId?: string;
  role?: string;
  action?: string;
  targetId?: string;
  isBoss?: boolean;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
  hp?: number;
  maxHp?: number;
  alive?: boolean;
}

interface RawResourceState {
  id?: string;
  resourceType?: string;
  objectId?: string;
  x?: number;
  z?: number;
  rotationY?: number;
  scale?: number;
  remaining?: number;
  maxAmount?: number;
}

interface RawPalisadeState {
  gameName?: string;
  hostSessionId?: string;
  mapId?: string;
  gameMode?: string;
  phase?: string;
  roundNumber?: number;
  waveNumber?: number;
  wavePhase?: string;
  waveTimerSeconds?: number;
  enemiesRemaining?: number;
  baseHp?: number;
  baseMaxHp?: number;
  players?: Iterable<RawPlayerBoxState> & {
    forEach?: (cb: (player: RawPlayerBoxState, key: string) => void) => void;
  };
  structures?: Iterable<RawStructureState> & {
    forEach?: (cb: (structure: RawStructureState, key: string) => void) => void;
  };
  resources?: Iterable<RawResourceState> & {
    forEach?: (cb: (res: RawResourceState, key: string) => void) => void;
  };
  projectiles?: Iterable<RawProjectileState> & {
    forEach?: (cb: (proj: RawProjectileState, key: string) => void) => void;
  };
  npcs?: Iterable<RawNpcState> & {
    forEach?: (cb: (npc: RawNpcState, key: string) => void) => void;
  };
}

function extractNpcs(room: Room): NpcCombatSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.npcs) {
    return [];
  }
  const out: NpcCombatSnapshot[] = [];
  const collect = (item: RawNpcState, key: string): void => {
    const id = item.id || key;
    if (!id) {
      return;
    }
    const role: NpcRole =
      item.role === 'attacker' ||
      item.role === 'boss' ||
      item.role === 'defender' ||
      item.role === 'dummy'
        ? item.role
        : item.kind === 'training_dummy'
          ? 'dummy'
          : 'attacker';
    const action: NpcAction =
      item.action === 'idle' ||
      item.action === 'move' ||
      item.action === 'attack' ||
      item.action === 'special_attack' ||
      item.action === 'downed'
        ? item.action
        : 'idle';
    out.push({
      id,
      name: item.name || 'NPC',
      kind: item.kind === 'training_dummy' ? 'training_dummy' : 'npc',
      archetypeId: typeof item.archetypeId === 'string' ? item.archetypeId : undefined,
      role,
      action,
      targetId: typeof item.targetId === 'string' ? item.targetId : undefined,
      isBoss: Boolean(item.isBoss),
      x: typeof item.x === 'number' ? item.x : 0,
      y: typeof item.y === 'number' ? item.y : 0.5,
      z: typeof item.z === 'number' ? item.z : 0,
      rotationY: typeof item.rotationY === 'number' ? item.rotationY : 0,
      hp: typeof item.hp === 'number' ? item.hp : 0,
      maxHp: typeof item.maxHp === 'number' ? item.maxHp : 100,
      alive: item.alive !== false,
    });
  };
  if (typeof rawState.npcs.forEach === 'function') {
    rawState.npcs.forEach(collect);
  } else {
    let idx = 0;
    for (const item of rawState.npcs) {
      collect(item, item.id || String(idx));
      idx += 1;
    }
  }
  return out;
}

function extractResources(room: Room): ResourceNodeSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.resources) {
    return [];
  }
  const out: ResourceNodeSnapshot[] = [];
  const collect = (item: RawResourceState, key: string): void => {
    const id = item.id || key;
    if (!id || !item.objectId) {
      return;
    }
    out.push({
      id,
      resourceType: item.resourceType === 'stone' ? 'stone' : 'wood',
      objectId: item.objectId,
      x: typeof item.x === 'number' ? item.x : 0,
      z: typeof item.z === 'number' ? item.z : 0,
      rotationY: typeof item.rotationY === 'number' ? item.rotationY : 0,
      scale: typeof item.scale === 'number' ? item.scale : 1,
      remaining: typeof item.remaining === 'number' ? item.remaining : 0,
      maxAmount: typeof item.maxAmount === 'number' ? item.maxAmount : 0,
    });
  };
  if (typeof rawState.resources.forEach === 'function') {
    rawState.resources.forEach(collect);
  } else {
    let idx = 0;
    for (const item of rawState.resources) {
      collect(item, item.id || String(idx));
      idx += 1;
    }
  }
  return out;
}

function buildResourcesSignature(mapId: string, resources: ResourceNodeSnapshot[]): string {
  return `${mapId}::${resources.map((r) => `${r.id}:${r.remaining}`).join('|')}`;
}

function extractProjectiles(room: Room): ProjectileSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.projectiles) {
    return [];
  }
  const out: ProjectileSnapshot[] = [];
  const collect = (item: RawProjectileState, key: string): void => {
    const id = item.id || key;
    if (!id || !item.definitionId) {
      return;
    }
    out.push({
      id,
      definitionId: item.definitionId,
      ownerId: item.ownerId || '',
      x: typeof item.x === 'number' ? item.x : 0,
      y: typeof item.y === 'number' ? item.y : 0,
      z: typeof item.z === 'number' ? item.z : 0,
      vx: typeof item.vx === 'number' ? item.vx : 0,
      vy: typeof item.vy === 'number' ? item.vy : 0,
      vz: typeof item.vz === 'number' ? item.vz : 0,
      createdAtMs: typeof item.createdAtMs === 'number' ? item.createdAtMs : 0,
    });
  };
  if (typeof rawState.projectiles.forEach === 'function') {
    rawState.projectiles.forEach(collect);
  } else {
    let idx = 0;
    for (const item of rawState.projectiles) {
      collect(item, item.id || String(idx));
      idx += 1;
    }
  }
  return out;
}

function computeRawNpcsSignature(room: Room): string {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.npcs) {
    return '';
  }
  const parts: string[] = [];
  const push = (item: RawNpcState, key: string): void => {
    const id = item.id || key;
    if (!id) {
      return;
    }
    parts.push(
      `${id}:${item.x ?? 0}:${item.y ?? 0}:${item.z ?? 0}:${item.rotationY ?? 0}:${item.hp ?? 0}:${item.alive === false ? 0 : 1}:${item.action ?? ''}`
    );
  };
  if (typeof rawState.npcs.forEach === 'function') {
    rawState.npcs.forEach(push);
  } else {
    let idx = 0;
    for (const item of rawState.npcs) {
      push(item, item.id || String(idx));
      idx += 1;
    }
  }
  return parts.join('|');
}

function computeRawStructuresSignatures(room: Room): {
  layoutSig: string;
  fullSig: string;
} {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.structures) {
    return { layoutSig: '', fullSig: '' };
  }
  const layoutParts: string[] = [];
  const fullParts: string[] = [];
  const push = (item: RawStructureState, key: string): void => {
    const id = item.id || key;
    if (!id || !item.structureId) {
      return;
    }
    const base = `${id}:${item.structureId}:${item.x ?? 0}:${item.z ?? 0}:${item.rotationY ?? 0}:${item.interactionState ?? ''}`;
    layoutParts.push(base);
    fullParts.push(`${base}:${item.hp ?? ''}`);
  };
  if (typeof rawState.structures.forEach === 'function') {
    rawState.structures.forEach(push);
  } else {
    let idx = 0;
    for (const item of rawState.structures) {
      push(item, item.id || String(idx));
      idx += 1;
    }
  }
  return { layoutSig: layoutParts.join('|'), fullSig: fullParts.join('|') };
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
      ...(typeof item.hp === 'number' ? { hp: item.hp } : {}),
      ...(typeof item.maxHp === 'number' ? { maxHp: item.maxHp } : {}),
      ...(typeof item.interactionState === 'string'
        ? { interactionState: item.interactionState }
        : {}),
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

export function buildRosterSignature(
  gameName: string,
  phase: RoomPhase,
  hostSessionId: string,
  mapId: string,
  gameMode: GameModeId,
  players: PlayerBoxSnapshot[]
): string {
  const playerPart = players
    .map(
      (p) =>
        `${p.sessionId}:${p.name}:${p.color}:${p.buildType}:${p.ready ? '1' : '0'}:${p.hasChosenBuild ? '1' : '0'}:${p.hp}:${p.alive ? '1' : '0'}:${p.weaponStyle ?? 'unarmed'}:${p.selectedProjectileId}:${p.connectionQuality}:${Math.round(p.pingMs / 10)}`
    )
    .join('|');
  return `${gameName}::${phase}::${hostSessionId}::${mapId}::${gameMode}::${playerPart}`;
}

function extractPlayers(room: Room): {
  renderPlayers: RenderPlayerCharacter[];
  lobbyPlayers: PlayerBoxSnapshot[];
} {
  const rawState = room.state as RawPalisadeState | undefined;
  if (!rawState?.players) {
    return { renderPlayers: [], lobbyPlayers: [] };
  }

  const collected: PlayerBoxSnapshot[] = [];
  const collect = (player: RawPlayerBoxState, key: string): void => {
    const sessionId = player.sessionId || key;
    const action: PlayerAction =
      player.action === 'move' || player.action === 'downed' || player.action === 'attack'
        ? player.action
        : 'idle';
    const buildType: CharacterBuildType = isCharacterBuildType(player.buildType)
      ? player.buildType
      : 'regular';
    const weaponStyle: WeaponStyle = isWeaponStyle(player.weaponStyle)
      ? sanitizeWeaponStyleForBuild(buildType, player.weaponStyle)
      : buildType === 'mage'
        ? 'mage_hand'
        : 'unarmed';
    const connectionQuality: ConnectionQuality = isConnectionQuality(
      player.connectionQuality
    )
      ? player.connectionQuality
      : 'good';
    const maxHp = typeof player.maxHp === 'number' ? player.maxHp : PLAYER_MAX_HP;
    const hp = typeof player.hp === 'number' ? player.hp : maxHp;
    const alive = typeof player.alive === 'boolean' ? player.alive : hp > 0;
    collected.push({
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
      weaponStyle,
      hp,
      maxHp,
      alive,
      buildType,
      ready: Boolean(player.ready),
      hasChosenBuild: Boolean(player.hasChosenBuild),
      selectedProjectileId:
        typeof player.selectedProjectileId === 'string'
          ? player.selectedProjectileId
          : getDefaultProjectileIdForStyle(buildType === 'mage' ? 'mage_hand' : 'bow'),
      pingMs: typeof player.pingMs === 'number' ? player.pingMs : 0,
      connectionQuality,
      lastInputSeq: typeof player.lastInputSeq === 'number' ? player.lastInputSeq : 0,
      joinOrder: typeof player.joinOrder === 'number' ? player.joinOrder : 0,
      connected: player.connected !== false,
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

  collected.sort((a, b) => a.joinOrder - b.joinOrder);
  const renderPlayers: RenderPlayerCharacter[] = collected.map((p) => ({
    sessionId: p.sessionId,
    name: p.name,
    color: p.color,
    x: p.x,
    y: p.y,
    z: p.z,
    rotationY: p.rotationY,
    vx: p.vx,
    vz: p.vz,
    action: p.action,
    weaponStyle: p.weaponStyle,
    hp: p.hp,
    maxHp: p.maxHp,
    alive: p.alive,
    buildType: p.buildType,
    lastInputSeq: p.lastInputSeq,
    isLocal: p.sessionId === room.sessionId,
  }));
  return { renderPlayers, lobbyPlayers: collected };
}

function toBuildRejectedPayload(raw: unknown): BuildRejectedEventPayload {
  if (typeof raw === 'object' && raw !== null) {
    const record = raw as Partial<BuildRejectedEventPayload>;
    if (typeof record.reason === 'string' && typeof record.message === 'string') {
      return {
        reason: record.reason,
        message: record.message,
        ...(typeof record.structureId === 'string'
          ? { structureId: record.structureId }
          : {}),
      };
    }
  }
  return {
    reason: 'invalid_payload',
    message: 'Build action was rejected by the server.',
  };
}

function toChatMessagePayload(raw: unknown): ChatMessageEventPayload | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as Partial<ChatMessageEventPayload>;
  if (
    typeof record.id !== 'string' ||
    typeof record.text !== 'string' ||
    (record.kind !== 'player' && record.kind !== 'system' && record.kind !== 'warning')
  ) {
    return null;
  }
  return {
    id: record.id,
    kind: record.kind,
    text: record.text,
    timestamp: typeof record.timestamp === 'number' ? record.timestamp : Date.now(),
    ...(typeof record.senderName === 'string' ? { senderName: record.senderName } : {}),
    ...(typeof record.senderColor === 'string' ? { senderColor: record.senderColor } : {}),
    ...(typeof record.senderSessionId === 'string'
      ? { senderSessionId: record.senderSessionId }
      : {}),
  };
}

function appendChatMessage(
  messages: ChatMessageEventPayload[],
  entry: ChatMessageEventPayload
): ChatMessageEventPayload[] {
  const next = [...messages, entry];
  if (next.length > MAX_CHAT_HISTORY) {
    return next.slice(next.length - MAX_CHAT_HISTORY);
  }
  return next;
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
  phase: RoomPhase;
  hostSessionId: string;
  mapId: string;
  gameMode: GameModeId;
  roundNumber: number;
  waveNumber: number;
  wavePhase: WavePhase;
  waveTimerSeconds: number;
  enemiesRemaining: number;
  baseHp: number;
  baseMaxHp: number;
  gameName: string;
  players: RenderPlayerCharacter[];
  lobbyPlayers: PlayerBoxSnapshot[];
  structures: StructureSnapshot[];
  resources: ResourceNodeSnapshot[];
  chatMessages: ChatMessageEventPayload[];
  chatFilter: ChatFilter;
  isChatOpen: boolean;
  unreadChatCount: number;
  error: string;
  notice: string;
  copied: boolean;
}

type GameRoomAction =
  | { type: 'CONNECT_STARTED' }
  | {
      type: 'STATE_SYNCED';
      payload: {
        gameName: string;
        phase: RoomPhase;
        hostSessionId: string;
        mapId: string;
        gameMode: GameModeId;
        roundNumber: number;
        players: RenderPlayerCharacter[];
        lobbyPlayers: PlayerBoxSnapshot[];
      };
    }
  | {
      type: 'WAVE_SYNCED';
      payload: {
        waveNumber: number;
        wavePhase: WavePhase;
        waveTimerSeconds: number;
        enemiesRemaining: number;
        baseHp: number;
        baseMaxHp: number;
      };
    }
  | { type: 'STRUCTURES_SYNCED'; payload: StructureSnapshot[] }
  | { type: 'RESOURCES_SYNCED'; payload: ResourceNodeSnapshot[] }
  | { type: 'CHAT_MESSAGE_ADDED'; payload: ChatMessageEventPayload }
  | { type: 'CHAT_TOGGLED' }
  | { type: 'CHAT_FILTER_CHANGED'; payload: ChatFilter }
  | { type: 'CONNECT_FAILED'; payload: string }
  | { type: 'SET_NOTICE'; payload: string }
  | { type: 'SET_COPIED'; payload: boolean };

function roomReducer(state: GameRoomState, action: GameRoomAction): GameRoomState {
  switch (action.type) {
    case 'CONNECT_STARTED':
      return {
        ...state,
        status: 'connecting',
        phase: 'lobby',
        hostSessionId: '',
        mapId: DEFAULT_GAME_MAP_ID,
        gameMode: DEFAULT_GAME_MODE,
        resources: [],
        chatMessages: [],
        unreadChatCount: 0,
        error: '',
        notice: '',
      };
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
    case 'WAVE_SYNCED':
      return {
        ...state,
        waveNumber: action.payload.waveNumber,
        wavePhase: action.payload.wavePhase,
        waveTimerSeconds: action.payload.waveTimerSeconds,
        enemiesRemaining: action.payload.enemiesRemaining,
        baseHp: action.payload.baseHp,
        baseMaxHp: action.payload.baseMaxHp,
      };
    case 'RESOURCES_SYNCED':
      return { ...state, resources: action.payload };
    case 'CHAT_MESSAGE_ADDED':
      return {
        ...state,
        chatMessages: appendChatMessage(state.chatMessages, action.payload),
        unreadChatCount: state.isChatOpen ? 0 : state.unreadChatCount + 1,
      };
    case 'CHAT_TOGGLED': {
      const nextOpen = !state.isChatOpen;
      return {
        ...state,
        isChatOpen: nextOpen,
        unreadChatCount: nextOpen ? 0 : state.unreadChatCount,
      };
    }
    case 'CHAT_FILTER_CHANGED':
      return { ...state, chatFilter: action.payload };
    case 'CONNECT_FAILED':
      return { ...state, status: 'error', error: action.payload, notice: '' };
    case 'SET_NOTICE':
      return { ...state, notice: action.payload };
    case 'SET_COPIED':
      return { ...state, copied: action.payload };
    default:
      return state;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function useGameRoom(roomId: string) {
  const navigate = useNavigate();
  const {
    playerName,
    consumeRoomIfMatches,
    setActiveRoom,
    leaveActiveRoom,
  } = useGameSession();
  const viewport = usePalisadeViewportController({ localSimulationMode: 'networked' });
  const {
    dispatch: dispatchViewport,
    engineRef: viewportEngineRef,
    recordSentInput: recordViewportSentInput,
  } = viewport;
  const [activeRoomRef, setActiveRoomRef] = useState<Room | null>(null);
  const [localWeaponStyle, setLocalWeaponStyle] = useState<WeaponStyle>('unarmed');
  const [localProjectileId, setLocalProjectileId] = useState<string>(
    getDefaultProjectileIdForStyle('bow')
  );
  const [isPauseOpen, setIsPauseOpen] = useState(false);
  const movementInputRef = useRef<KeyboardMovementInput | null>(null);
  const touchMoveRef = useRef<{ moveX: number; moveZ: number }>({ moveX: 0, moveZ: 0 });
  const jumpQueuedRef = useRef(false);
  const touchJumpPendingRef = useRef(false);
  const sendMovementInputRef = useRef<((keys: MovementKeyState) => void) | null>(null);
  const isPauseOpenRef = useRef(false);
  const rosterSignatureRef = useRef('');
  const structuresLayoutSignatureRef = useRef('');
  const structuresFullSignatureRef = useRef('');
  const npcsSignatureRef = useRef('');
  const lastProjectileCountRef = useRef(-1);
  const resourcesSignatureRef = useRef('');
  const waveSignatureRef = useRef('');
  const inputSeqRef = useRef(0);
  const lastSentYawRef = useRef(0);
  const lastSentHasAimRef = useRef(false);
  const lastSentMovingRef = useRef(false);
  const intentionalLeaveRef = useRef(false);
  const kickedMessageRef = useRef<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const localEventSeqRef = useRef(0);
  const isChatOpenRef = useRef(true);

  const [state, dispatch] = useReducer(roomReducer, {
    status: 'connecting',
    phase: 'lobby',
    hostSessionId: '',
    mapId: DEFAULT_GAME_MAP_ID,
    gameMode: DEFAULT_GAME_MODE,
    roundNumber: 1,
    waveNumber: 0,
    wavePhase: 'idle',
    waveTimerSeconds: 0,
    enemiesRemaining: 0,
    baseHp: 0,
    baseMaxHp: 0,
    gameName: 'Palisade Game',
    players: [],
    lobbyPlayers: [],
    structures: [],
    resources: [],
    chatMessages: [],
    chatFilter: 'all',
    isChatOpen: true,
    unreadChatCount: 0,
    error: '',
    notice: '',
    copied: false,
  });
  isChatOpenRef.current = state.isChatOpen;
  isPauseOpenRef.current = isPauseOpen;

  const activeMap = useMemo(
    () => getMapDefinition(state.mapId) ?? getDefaultGameMapDefinition(),
    [state.mapId]
  );
  const preloadKeys = useMemo(
    () => [...MATCH_PRELOAD_ASSET_KEYS, ...getRequiredMapAssetKeys(activeMap)],
    [activeMap]
  );
  const preload = useAssetPreloader(preloadKeys, true);
  const mapCollision = useMemo(
    () => buildMapColliders(activeMap, state.resources.length > 0 ? state.resources : undefined),
    [activeMap, state.resources]
  );

  const showBuildNotice = useCallback((message: string): void => {
    dispatch({ type: 'SET_NOTICE', payload: message });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      dispatch({ type: 'SET_NOTICE', payload: '' });
    }, 3500);
  }, []);

  const pushLocalChatWarning = useCallback(
    (text: string): void => {
      localEventSeqRef.current += 1;
      dispatch({
        type: 'CHAT_MESSAGE_ADDED',
        payload: {
          id: `local_warn_${localEventSeqRef.current}`,
          kind: 'warning',
          text,
          timestamp: Date.now(),
        },
      });
      if (!isChatOpenRef.current) {
        showBuildNotice(text);
      }
    },
    [showBuildNotice]
  );

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/game/${encodeURIComponent(roomId)}`
      : `/game/${encodeURIComponent(roomId)}`;

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let joinedRoom: Room | null = null;
    intentionalLeaveRef.current = false;
    rosterSignatureRef.current = '';
    structuresLayoutSignatureRef.current = '';
    structuresFullSignatureRef.current = '';
    npcsSignatureRef.current = '';
    lastProjectileCountRef.current = -1;
    resourcesSignatureRef.current = '';
    waveSignatureRef.current = '';

    const syncSnapshot = (room: Room, forceRosterSync: boolean): void => {
      const rawState = room.state as RawPalisadeState | undefined;
      const gameName = rawState?.gameName || 'Palisade Game';
      const phase: RoomPhase = rawState?.phase === 'playing' ? 'playing' : 'lobby';
      const hostSessionId = rawState?.hostSessionId || '';
      const mapId = rawState?.mapId || DEFAULT_GAME_MAP_ID;
      const gameMode: GameModeId = isGameModeId(rawState?.gameMode)
        ? rawState.gameMode
        : DEFAULT_GAME_MODE;
      const roundNumber = typeof rawState?.roundNumber === 'number' ? rawState.roundNumber : 1;
      const { renderPlayers, lobbyPlayers } = extractPlayers(room);
      const resources = extractResources(room);

      // Push continuous transforms, projectiles, and NPCs directly to the 3D engine (zero React churn).
      dispatchViewport({ type: 'world/playersSynced', players: renderPlayers });

      const projectiles = extractProjectiles(room);
      if (
        forceRosterSync ||
        projectiles.length > 0 ||
        lastProjectileCountRef.current !== 0
      ) {
        lastProjectileCountRef.current = projectiles.length;
        dispatchViewport({ type: 'world/projectilesSynced', projectiles });
      }

      const nextNpcsSig = computeRawNpcsSignature(room);
      if (forceRosterSync || nextNpcsSig !== npcsSignatureRef.current) {
        npcsSignatureRef.current = nextNpcsSig;
        const npcs = extractNpcs(room);
        dispatchViewport({ type: 'world/npcsSynced', npcs });
      }

      const waveNumber = typeof rawState?.waveNumber === 'number' ? rawState.waveNumber : 0;
      const rawWavePhase = rawState?.wavePhase;
      const wavePhase: WavePhase =
        rawWavePhase === 'prep' ||
        rawWavePhase === 'active' ||
        rawWavePhase === 'intermission' ||
        rawWavePhase === 'victory' ||
        rawWavePhase === 'defeat'
          ? rawWavePhase
          : 'idle';
      const waveTimerSeconds =
        typeof rawState?.waveTimerSeconds === 'number' ? rawState.waveTimerSeconds : 0;
      const enemiesRemaining =
        typeof rawState?.enemiesRemaining === 'number' ? rawState.enemiesRemaining : 0;
      const baseHp = typeof rawState?.baseHp === 'number' ? rawState.baseHp : 0;
      const baseMaxHp = typeof rawState?.baseMaxHp === 'number' ? rawState.baseMaxHp : 0;
      const nextWaveSig = `${waveNumber}:${wavePhase}:${Math.ceil(waveTimerSeconds)}:${enemiesRemaining}:${baseHp}:${baseMaxHp}`;
      if (forceRosterSync || nextWaveSig !== waveSignatureRef.current) {
        waveSignatureRef.current = nextWaveSig;
        dispatch({
          type: 'WAVE_SYNCED',
          payload: {
            waveNumber,
            wavePhase,
            waveTimerSeconds: Math.ceil(waveTimerSeconds),
            enemiesRemaining,
            baseHp,
            baseMaxHp,
          },
        });
      }

      const nextResourcesSig = buildResourcesSignature(mapId, resources);
      if (forceRosterSync || nextResourcesSig !== resourcesSignatureRef.current) {
        resourcesSignatureRef.current = nextResourcesSig;
        dispatchViewport({
          type: 'world/mapSynced',
          mapId,
          resources: resources.length > 0 ? resources : undefined,
        });
        dispatch({ type: 'RESOURCES_SYNCED', payload: resources });
      }

      const { layoutSig, fullSig } = computeRawStructuresSignatures(room);
      if (forceRosterSync || fullSig !== structuresFullSignatureRef.current) {
        const layoutChanged =
          forceRosterSync || layoutSig !== structuresLayoutSignatureRef.current;
        structuresLayoutSignatureRef.current = layoutSig;
        structuresFullSignatureRef.current = fullSig;
        const structures = extractStructures(room);
        dispatchViewport({
          type: 'world/structuresSynced',
          structures,
          layoutChanged,
        });
        if (layoutChanged) {
          dispatch({ type: 'STRUCTURES_SYNCED', payload: structures });
        }
      }

      const nextSignature = buildRosterSignature(
        gameName,
        phase,
        hostSessionId,
        mapId,
        gameMode,
        lobbyPlayers
      );
      if (forceRosterSync || nextSignature !== rosterSignatureRef.current) {
        rosterSignatureRef.current = nextSignature;
        const localSnap = lobbyPlayers.find((p) => p.sessionId === room.sessionId);
        if (localSnap?.weaponStyle) {
          setLocalWeaponStyle(localSnap.weaponStyle);
          if (localSnap.selectedProjectileId) {
            setLocalProjectileId(localSnap.selectedProjectileId);
          }
        }
        dispatch({
          type: 'STATE_SYNCED',
          payload: {
            gameName,
            phase,
            hostSessionId,
            mapId,
            gameMode,
            roundNumber,
            players: renderPlayers,
            lobbyPlayers,
          },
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

        room.onMessage(SERVER_EVENTS.BUILD_REJECTED, (rawPayload: unknown) => {
          if (cancelled) {
            return;
          }
          const payload = toBuildRejectedPayload(rawPayload);
          dispatchViewport({
            type: 'event/emitted',
            event: { type: SERVER_EVENTS.BUILD_REJECTED, payload },
          });
          pushLocalChatWarning(payload.message);
        });

        room.onMessage(SERVER_EVENTS.CHAT_MESSAGE, (rawPayload: unknown) => {
          if (cancelled) {
            return;
          }
          const payload = toChatMessagePayload(rawPayload);
          if (payload) {
            dispatch({ type: 'CHAT_MESSAGE_ADDED', payload });
          }
        });

        room.onMessage(SERVER_EVENTS.PLAYER_ATTACK, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          const payload = rawPayload as Partial<PlayerAttackEventPayload>;
          if (!payload.sessionId || payload.sessionId === room.sessionId) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:player:attack',
              sessionId: payload.sessionId,
              comboStep: payload.comboStep === 2 ? 2 : 1,
              buffered: Boolean(payload.buffered),
              weaponStyle: isWeaponStyle(payload.weaponStyle)
                ? payload.weaponStyle
                : undefined,
              aimYaw: payload.aimYaw,
            },
          });
        });

        room.onMessage(SERVER_EVENTS.COMBAT_HIT, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:combat:hit',
              payload: rawPayload as CombatHitEventPayload,
            },
          });
        });

        room.onMessage(SERVER_EVENTS.NPC_ATTACK, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:npc:attack',
              payload: rawPayload as NpcAttackEventPayload,
            },
          });
        });

        room.onMessage(SERVER_EVENTS.NPC_SPECIAL_ATTACK, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:npc:special_attack',
              payload: rawPayload as NpcSpecialAttackEventPayload,
            },
          });
        });

        room.onMessage(SERVER_EVENTS.STRUCTURE_HIT, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:structure:hit',
              payload: rawPayload as StructureHitEventPayload,
            },
          });
        });

        room.onMessage(SERVER_EVENTS.STRUCTURE_DESTROYED, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:structure:destroyed',
              payload: rawPayload as StructureDestroyedEventPayload,
            },
          });
        });

        room.onMessage(SERVER_EVENTS.PLAYER_PING, (rawPayload: unknown) => {
          if (cancelled || typeof rawPayload !== 'object' || rawPayload === null) {
            return;
          }
          const record = rawPayload as Partial<PlayerPingEventPayload>;
          if (typeof record.seq === 'number') {
            room.send(CLIENT_COMMANDS.PLAYER_PONG, { seq: record.seq });
          }
        });

        room.onMessage(SERVER_EVENTS.LOBBY_KICKED, (rawPayload: unknown) => {
          if (cancelled) {
            return;
          }
          const record =
            typeof rawPayload === 'object' && rawPayload !== null
              ? (rawPayload as Partial<LobbyKickedEventPayload>)
              : {};
          const msg = record.kickedByName
            ? `You were kicked from the lobby by ${record.kickedByName}.`
            : 'You were kicked from the lobby by the party leader.';
          kickedMessageRef.current = msg;
        });

        room.onMessage(SERVER_EVENTS.LOBBY_DISBANDED, (rawPayload: unknown) => {
          if (cancelled) {
            return;
          }
          const record =
            typeof rawPayload === 'object' && rawPayload !== null
              ? (rawPayload as Partial<LobbyDisbandedEventPayload>)
              : {};
          const msg = record.disbandedByName
            ? `The lobby was disbanded by ${record.disbandedByName}.`
            : 'The lobby was disbanded by the party leader.';
          kickedMessageRef.current = msg;
        });

        room.onError((_code: number, message?: string) => {
          if (cancelled || intentionalLeaveRef.current) {
            return;
          }
          dispatch({
            type: 'CONNECT_FAILED',
            payload: message || 'Lost connection to the game server.',
          });
        });

        room.onLeave((code: number) => {
          if (cancelled || intentionalLeaveRef.current) {
            return;
          }
          setActiveRoomRef(null);
          setActiveRoom(null);
          if (code === 4001 || code === 4002 || kickedMessageRef.current) {
            const kickedMessage =
              kickedMessageRef.current ??
              (code === 4002
                ? 'The lobby was disbanded by the party leader.'
                : 'You were kicked from the lobby by the party leader.');
            kickedMessageRef.current = null;
            navigate('/game', { state: { kickedMessage } });
            return;
          }
          dispatch({
            type: 'CONNECT_FAILED',
            payload:
              code === 1000
                ? 'Disconnected from the game room.'
                : 'Connection to the game server was lost. The room may have closed.',
          });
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
  }, [
    consumeRoomIfMatches,
    dispatchViewport,
    playerName,
    pushLocalChatWarning,
    roomId,
    setActiveRoom,
  ]);

  useEffect(() => {
    if (
      !activeRoomRef ||
      state.status !== 'connected' ||
      state.phase !== 'playing' ||
      preload.status !== 'ready'
    ) {
      return;
    }

    const inputTracker = new KeyboardMovementInput();
    movementInputRef.current = inputTracker;
    const tickIntervalMs = Math.round(1000 / SIM_RATE_HZ);
    let lastSentAttackAimYaw: number | null = null;

    const sendMovementInput = (keys: MovementKeyState): void => {
      if (isPauseOpenRef.current) {
        return;
      }
      const engine = viewportEngineRef.current;
      const movementContext = engine?.getCameraMovementContext();
      const cameraYaw = movementContext?.cameraYaw ?? 0;
      const aimRotationY = movementContext?.facingYawOverride;
      const jump = Boolean(keys.jump || jumpQueuedRef.current);
      jumpQueuedRef.current = false;
      const isMoving =
        keys.forward ||
        keys.backward ||
        keys.left ||
        keys.right ||
        Math.hypot(touchMoveRef.current.moveX, touchMoveRef.current.moveZ) > 0.05;
      const isAttacking = Boolean(engine?.isLocalAttacking?.());
      const liveAim = isAttacking ? engine?.computeCurrentAim?.() : null;
      inputSeqRef.current += 1;
      lastSentYawRef.current = cameraYaw;
      lastSentHasAimRef.current = aimRotationY !== undefined;
      lastSentMovingRef.current = isMoving;
      lastSentAttackAimYaw = liveAim ? liveAim.aimYaw : null;

      const payload: PlayerInputPayload = {
        forward: keys.forward,
        backward: keys.backward,
        left: keys.left,
        right: keys.right,
        ...(jump ? { jump: true } : {}),
        ...(Math.hypot(touchMoveRef.current.moveX, touchMoveRef.current.moveZ) > 0.05
          ? { moveX: touchMoveRef.current.moveX, moveZ: touchMoveRef.current.moveZ }
          : {}),
        cameraYaw,
        seq: inputSeqRef.current,
      };
      if (aimRotationY !== undefined) {
        payload.aimRotationY = aimRotationY;
      }
      if (liveAim) {
        payload.aimYaw = liveAim.aimYaw;
        payload.aimPitch = liveAim.aimPitch;
      }

      activeRoomRef.send(CLIENT_COMMANDS.PLAYER_INPUT, payload);
      // Omit explicit dtSeconds so LocalPlayerPredictor measures true elapsed time between sends.
      recordViewportSentInput(payload);
    };
    sendMovementInputRef.current = sendMovementInput;

    const unsubscribe = inputTracker.subscribe((keys) => {
      sendMovementInput(keys);
    });

    const intervalId = window.setInterval(() => {
      const keys = inputTracker.getState();
      const isMoving =
        keys.forward ||
        keys.backward ||
        keys.left ||
        keys.right ||
        Math.hypot(touchMoveRef.current.moveX, touchMoveRef.current.moveZ) > 0.05;
      const engine = viewportEngineRef.current;
      const movementContext = engine?.getCameraMovementContext();
      const currentYaw = movementContext?.cameraYaw ?? 0;
      const currentHasAim = movementContext?.facingYawOverride !== undefined;
      const yawChanged = Math.abs(normalizeYaw(currentYaw - lastSentYawRef.current)) > 0.02;
      const aimModeChanged = currentHasAim !== lastSentHasAimRef.current;
      const isAttacking = Boolean(engine?.isLocalAttacking?.());
      const liveAim = isAttacking ? engine?.computeCurrentAim?.() : null;
      const attackAimChanged =
        liveAim !== null &&
        liveAim !== undefined &&
        (lastSentAttackAimYaw === null ||
          Math.abs(normalizeYaw(liveAim.aimYaw - lastSentAttackAimYaw)) > 0.03);

      if (
        isMoving ||
        lastSentMovingRef.current ||
        yawChanged ||
        aimModeChanged ||
        attackAimChanged
      ) {
        sendMovementInput(keys);
      }
    }, tickIntervalMs);

    return () => {
      window.clearInterval(intervalId);
      unsubscribe();
      inputTracker.dispose();
      movementInputRef.current = null;
      sendMovementInputRef.current = null;
    };
  }, [
    activeRoomRef,
    preload.status,
    recordViewportSentInput,
    state.phase,
    state.status,
    viewportEngineRef,
  ]);

  const handlePlaceStructures = useCallback(
    (placements: StructurePlacementInput[]): void => {
      if (!activeRoomRef || placements.length === 0) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.BUILD_PLACE, { placements });
    },
    [activeRoomRef]
  );

  const handleRemoveStructure = useCallback(
    (structureId: string): void => {
      if (!activeRoomRef || !structureId) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.BUILD_REMOVE, { structureId });
    },
    [activeRoomRef]
  );

  const handleSendChatMessage = useCallback(
    (text: string): void => {
      if (!activeRoomRef) {
        return;
      }
      const sanitized = sanitizeChatSendPayload({ text });
      if (!sanitized) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.CHAT_SEND, sanitized);
    },
    [activeRoomRef]
  );

  const handleToggleChat = useCallback((): void => {
    dispatch({ type: 'CHAT_TOGGLED' });
  }, []);

  const handleChangeChatFilter = useCallback((filter: ChatFilter): void => {
    dispatch({ type: 'CHAT_FILTER_CHANGED', payload: filter });
  }, []);

  const localPlayer = state.lobbyPlayers.find(
    (player) => player.sessionId === activeRoomRef?.sessionId
  );
  const localBuildType: CharacterBuildType = localPlayer?.buildType ?? 'regular';
  const isPlaying = state.phase === 'playing';
  const isLocalAlive = localPlayer?.alive ?? true;
  const needsBuildChoice =
    state.status === 'connected' && isPlaying && Boolean(localPlayer) && !localPlayer!.hasChosenBuild;
  const waveEnded =
    state.gameMode === 'survivor' &&
    (state.wavePhase === 'victory' || state.wavePhase === 'defeat');
  const showDowned =
    state.status === 'connected' &&
    isPlaying &&
    Boolean(localPlayer?.hasChosenBuild) &&
    !isLocalAlive &&
    (localPlayer?.hp ?? 0) <= 0;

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

  const isConnected = Boolean(activeRoomRef) && state.status === 'connected';
  const isAssetsReady = preload.status === 'ready';
  const buildMode = useBuildMode({
    catalog: PLAYER_BUILDABLE_STRUCTURES,
    structures: state.structures,
    engine: viewport.engine,
    localSessionId: activeRoomRef?.sessionId ?? null,
    mapSize: activeMap.playableSize,
    blockedRanges: mapCollision.buildBlockerRanges,
    enabled:
      isConnected &&
      isAssetsReady &&
      isPlaying &&
      isLocalAlive &&
      !needsBuildChoice &&
      !isPauseOpen &&
      !waveEnded,
    onPlaceStructures: handlePlaceStructures,
    onRemoveStructure: handleRemoveStructure,
    onPlacementBlocked: pushLocalChatWarning,
  });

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
  }, [buildMode.isBuildMode, isPauseOpen, isPlaying, needsBuildChoice, showDowned, waveEnded]);

  const handleOpenPauseMenu = useCallback((): void => {
    if (!isPlaying || needsBuildChoice || showDowned || waveEnded) {
      return;
    }
    setIsPauseOpen(true);
  }, [isPlaying, needsBuildChoice, showDowned, waveEnded]);

  const handleResumeGame = useCallback((): void => {
    setIsPauseOpen(false);
  }, []);

  const handleJump = useCallback((): void => {
    if (
      !activeRoomRef ||
      !isPlaying ||
      !isLocalAlive ||
      needsBuildChoice ||
      isPauseOpen ||
      waveEnded
    ) {
      return;
    }
    jumpQueuedRef.current = true;
    touchJumpPendingRef.current = true;
    const keys = movementInputRef.current?.getState() ?? {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
    };
    sendMovementInputRef.current?.({ ...keys, jump: true });
  }, [activeRoomRef, isLocalAlive, isPauseOpen, isPlaying, needsBuildChoice, waveEnded]);

  const handleEndGame = useCallback((): void => {
    setIsPauseOpen(false);
    activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_END_GAME, {});
  }, [activeRoomRef]);

  const handleObjectInteract = useCallback(
    (objectId: string): void => {
      if (!activeRoomRef || !objectId) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.OBJECT_INTERACT, { objectId });
    },
    [activeRoomRef]
  );

  const handleEarlyStartWave = useCallback((): void => {
    activeRoomRef?.send(CLIENT_COMMANDS.WAVE_START_EARLY, {});
  }, [activeRoomRef]);

  const interaction = useObjectInteraction({
    engine: viewport.engine,
    structures: state.structures,
    enabled:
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

  const handleSelectWeaponStyle = useCallback(
    (style: WeaponStyle): void => {
      const sanitized = sanitizeWeaponStyleForBuild(localBuildType, style);
      setLocalWeaponStyle(sanitized);
      const defaultProj = getDefaultProjectileIdForStyle(sanitized);
      if (defaultProj) {
        setLocalProjectileId((prev) => sanitizeProjectileIdForStyle(sanitized, prev));
      }
      activeRoomRef?.send(CLIENT_COMMANDS.PLAYER_WEAPON, { weaponStyle: sanitized });
    },
    [activeRoomRef, localBuildType]
  );

  const handleSelectProjectile = useCallback(
    (projectileId: string): void => {
      const sanitized = sanitizeProjectileIdForStyle(localWeaponStyle, projectileId);
      if (!sanitized) {
        return;
      }
      setLocalProjectileId(sanitized);
      activeRoomRef?.send(CLIENT_COMMANDS.PLAYER_PROJECTILE, { projectileId: sanitized });
    },
    [activeRoomRef, localWeaponStyle]
  );

  const handleLocalAttack = useCallback(
    (weaponStyle: WeaponStyle, aim: AttackAimInfo, triggeredStep: 1 | 2): void => {
      if (!activeRoomRef || !isPlaying || !isLocalAlive || needsBuildChoice) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.PLAYER_ATTACK, {
        comboStep: triggeredStep,
        weaponStyle,
        aimYaw: aim.aimYaw,
        aimPitch: aim.aimPitch,
        projectileId: sanitizeProjectileIdForStyle(weaponStyle, localProjectileId) || undefined,
      });
    },
    [activeRoomRef, isLocalAlive, isPlaying, localProjectileId, needsBuildChoice]
  );

  const handleLobbyReady = useCallback(
    (buildType: CharacterBuildType, ready: boolean): void => {
      activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_READY, { buildType, ready });
    },
    [activeRoomRef]
  );

  const handleLobbyStart = useCallback((): void => {
    activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_START, {});
  }, [activeRoomRef]);

  const handleTransferLeader = useCallback(
    (targetSessionId: string): void => {
      activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_TRANSFER_LEADER, { targetSessionId });
    },
    [activeRoomRef]
  );

  const handleKickPlayer = useCallback(
    (targetSessionId: string): void => {
      activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_KICK, { targetSessionId });
    },
    [activeRoomRef]
  );

  const handleUpdateLobbySettings = useCallback(
    (settings: LobbyUpdateSettingsPayload): void => {
      activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, settings);
    },
    [activeRoomRef]
  );

  const handleDisbandLobby = useCallback((): void => {
    activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_DISBAND, {});
  }, [activeRoomRef]);

  const handleTouchMoveChange = useCallback(
    (vector: { moveX: number; moveZ: number }): void => {
      touchMoveRef.current = vector;
    },
    []
  );

  const handleTouchAttack = useCallback(
    (aimYawOverride?: number): void => {
      if (!activeRoomRef || !isPlaying || !isLocalAlive || needsBuildChoice) {
        return;
      }
      const engine = viewportEngineRef.current;
      const aim = engine?.computeCurrentAim?.();
      const resolvedYaw = aimYawOverride ?? aim?.aimYaw ?? localPlayer?.rotationY ?? 0;
      const triggered = engine?.tryTriggerLocalAttack(
        activeRoomRef.sessionId,
        localWeaponStyle,
        resolvedYaw
      );
      if (!triggered) {
        return;
      }
      activeRoomRef.send(CLIENT_COMMANDS.PLAYER_ATTACK, {
        comboStep: triggered.step,
        weaponStyle: localWeaponStyle,
        aimYaw: resolvedYaw,
        aimPitch: aim?.aimPitch ?? 0,
        projectileId:
          sanitizeProjectileIdForStyle(localWeaponStyle, localProjectileId) || undefined,
      });
    },
    [
      activeRoomRef,
      isLocalAlive,
      isPlaying,
      localPlayer?.rotationY,
      localProjectileId,
      localWeaponStyle,
      needsBuildChoice,
      viewportEngineRef,
    ]
  );

  const handleResetRound = useCallback((): void => {
    activeRoomRef?.send(CLIENT_COMMANDS.LOBBY_RESET_ROUND, {});
  }, [activeRoomRef]);

  const handleRespawn = useCallback((): void => {
    activeRoomRef?.send(CLIENT_COMMANDS.PLAYER_RESPAWN, {});
  }, [activeRoomRef]);

  useAttackInput({
    engine: viewport.engine,
    localSessionId: activeRoomRef?.sessionId ?? null,
    weaponStyle: localWeaponStyle,
    enabled:
      isConnected &&
      isAssetsReady &&
      isPlaying &&
      isLocalAlive &&
      !needsBuildChoice &&
      !isPauseOpen &&
      !waveEnded,
    isBuildMode: buildMode.isBuildMode,
    onAttack: handleLocalAttack,
  });

  const localPlayerName =
    localPlayer?.name || playerName.trim() || 'Settler';

  const getMovementInput = useCallback((): MovementKeyState | null => {
    if (isPauseOpenRef.current) {
      return null;
    }
    const keys = movementInputRef.current?.getState();
    const touch = touchMoveRef.current;
    const touchJump = touchJumpPendingRef.current;
    if (touchJump) {
      touchJumpPendingRef.current = false;
    }
    if (Math.hypot(touch.moveX, touch.moveZ) > 0.05 || touchJump) {
      return {
        forward: Boolean(keys?.forward) || touch.moveZ > 0.25,
        backward: Boolean(keys?.backward) || touch.moveZ < -0.25,
        left: Boolean(keys?.left) || touch.moveX < -0.25,
        right: Boolean(keys?.right) || touch.moveX > 0.25,
        jump: Boolean(keys?.jump) || touchJump,
      };
    }
    return keys ?? null;
  }, []);

  const handleCopyShareLink = useCallback(async (): Promise<void> => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      dispatch({ type: 'SET_COPIED', payload: true });
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        dispatch({ type: 'SET_COPIED', payload: false });
      }, 2000);
    }
  }, [shareUrl]);

  const handleLeaveGame = useCallback(async (): Promise<void> => {
    intentionalLeaveRef.current = true;
    await leaveActiveRoom();
    setActiveRoomRef(null);
    navigate('/game');
  }, [leaveActiveRoom, navigate]);

  const handleResetCamera = useCallback((): void => {
    dispatchViewport({ type: 'camera/reset' });
  }, [dispatchViewport]);

  const handleChangeCameraMode = useCallback(
    (mode: CameraModeId): void => {
      // Switch synchronously inside the click gesture so OTS can acquire Pointer Lock.
      dispatchViewport({ type: 'camera/modeSet', mode });
    },
    [dispatchViewport]
  );

  return {
    state,
    activeMap,
    roomId,
    shareUrl,
    localPlayer,
    localSessionId: activeRoomRef?.sessionId ?? '',
    localBuildType,
    localPlayerName,
    localProjectileId,
    needsBuildChoice,
    isPauseOpen,
    waveEnded,
    showDowned,
    isLeader: Boolean(activeRoomRef?.sessionId) && activeRoomRef?.sessionId === state.hostSessionId,
    viewport,
    preload,
    isConnected,
    buildCatalog: PLAYER_BUILDABLE_STRUCTURES,
    buildMode,
    interaction,
    localWeaponStyle,
    handleSelectWeaponStyle,
    handleSelectProjectile,
    handleEarlyStartWave,
    handleObjectInteract,
    handleLobbyReady,
    handleLobbyStart,
    handleTransferLeader,
    handleKickPlayer,
    handleUpdateLobbySettings,
    handleDisbandLobby,
    handleTouchMoveChange,
    handleTouchAttack,
    handleResetRound,
    handleRespawn,
    handleJump,
    handleOpenPauseMenu,
    handleResumeGame,
    handleEndGame,
    getMovementInput,
    handleCopyShareLink,
    handleLeaveGame,
    handleResetCamera,
    handleChangeCameraMode,
    handleToggleChat,
    handleChangeChatFilter,
    handleSendChatMessage,
    handleBackToLobby: () => navigate('/game'),
  };
}
