import type { Room } from '@colyseus/sdk';
import {
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  PLAYER_MAX_HP,
  classifyConnectionQuality,
  isCharacterBuildType,
  isGameModeId,
  isSkillId,
  isWeaponId,
  isWeaponStyle,
  parseWeaponIdsCsv,
  resolveWeaponDefinition,
  sanitizeWeaponIdForClass,
  type BuildAppearance,
  type BuildGearLoadout,
  type BuildRejectedEventPayload,
  type CharacterBuildType,
  type ChatMessageEventPayload,
  type ConnectionQuality,
  type DuelPhase,
  type DuelWinReason,
  type GameModeId,
  type NpcAction,
  type NpcCombatSnapshot,
  type NpcRole,
  type PlayerAction,
  type PlayerBoxSnapshot,
  type ProjectileSnapshot,
  type ResourceNodeSnapshot,
  type RoomPhase,
  type SkillId,
  type StructureSnapshot,
  type WavePhase,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import type { EngineAction } from '../engine/core/EngineActions';
import type { RenderPlayerCharacter } from '../engine/core/SceneLayer';

export interface RawPlayerBoxState {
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
  weaponId?: string;
  hp?: number;
  maxHp?: number;
  alive?: boolean;
  spectating?: boolean;
  buildType?: string;
  buildName?: string;
  skinTone?: string;
  clothColor?: string;
  hairColor?: string;
  hairAssetKey?: string;
  facialHairAssetKey?: string;
  helmAssetKey?: string;
  bodyAssetKey?: string;
  legsAssetKey?: string;
  bootsAssetKey?: string;
  glovesAssetKey?: string;
  beltAssetKey?: string;
  capeAssetKey?: string;
  loadoutWeaponsCsv?: string;
  specialSkillId?: string;
  ready?: boolean;
  hasChosenBuild?: boolean;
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

interface RawSurvivorModeState {
  waveNumber?: number;
  wavePhase?: string;
  waveTimerSeconds?: number;
  enemiesRemaining?: number;
  baseHp?: number;
  baseMaxHp?: number;
}

interface RawDuelPlayerStats {
  sessionId?: string;
  name?: string;
  wins?: number;
  losses?: number;
  streak?: number;
  bestStreak?: number;
  ringOuts?: number;
}

interface RawDuelModeState {
  duelPhase?: string;
  kingSessionId?: string;
  challengerSessionId?: string;
  queueOrder?: Iterable<string>;
  boutNumber?: number;
  phaseTimerSeconds?: number;
  matchElapsedSeconds?: number;
  lastWinnerSessionId?: string;
  lastWinReason?: string;
  stats?: Iterable<RawDuelPlayerStats> & {
    forEach?: (cb: (entry: RawDuelPlayerStats, key: string) => void) => void;
  };
}

export interface RawPalisadeState {
  gameName?: string;
  hostSessionId?: string;
  mapId?: string;
  gameMode?: string;
  phase?: string;
  roundNumber?: number;
  survivor?: RawSurvivorModeState;
  duel?: RawDuelModeState;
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

export interface WaveHudSnapshot {
  readonly waveNumber: number;
  readonly wavePhase: WavePhase;
  readonly waveTimerSeconds: number;
  readonly enemiesRemaining: number;
  readonly baseHp: number;
  readonly baseMaxHp: number;
}

export interface PingHudSnapshot {
  readonly pingMs: number;
  readonly connectionQuality: ConnectionQuality;
}

export interface DuelPlayerStatsSnapshot {
  readonly sessionId: string;
  readonly name: string;
  readonly wins: number;
  readonly losses: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly ringOuts: number;
}

export interface DuelHudSnapshot {
  readonly duelPhase: DuelPhase;
  readonly kingSessionId: string;
  readonly challengerSessionId: string;
  readonly queueOrder: readonly string[];
  readonly boutNumber: number;
  readonly phaseTimerSeconds: number;
  readonly matchElapsedSeconds: number;
  readonly lastWinnerSessionId: string;
  readonly lastWinReason: DuelWinReason;
  readonly stats: readonly DuelPlayerStatsSnapshot[];
}

export interface RosterSyncPayload {
  gameName: string;
  phase: RoomPhase;
  hostSessionId: string;
  mapId: string;
  gameMode: GameModeId;
  roundNumber: number;
  players: RenderPlayerCharacter[];
  lobbyPlayers: PlayerBoxSnapshot[];
}

export interface RoomBridgeCallbacks {
  dispatchViewport: (action: EngineAction) => void;
  onRosterSynced: (payload: RosterSyncPayload) => void;
  onStructuresSynced: (structures: StructureSnapshot[]) => void;
  onResourcesSynced: (resources: ResourceNodeSnapshot[]) => void;
  onWavePhaseChanged: (wavePhase: WavePhase, waveNumber: number, baseHp: number) => void;
}

const DEFAULT_WAVE_SNAPSHOT: WaveHudSnapshot = {
  waveNumber: 0,
  wavePhase: 'idle',
  waveTimerSeconds: 0,
  enemiesRemaining: 0,
  baseHp: 0,
  baseMaxHp: 0,
};

const DEFAULT_PING_SNAPSHOT: PingHudSnapshot = {
  pingMs: 0,
  connectionQuality: 'good',
};

const DEFAULT_DUEL_SNAPSHOT: DuelHudSnapshot = {
  duelPhase: 'idle',
  kingSessionId: '',
  challengerSessionId: '',
  queueOrder: [],
  boutNumber: 0,
  phaseTimerSeconds: 0,
  matchElapsedSeconds: 0,
  lastWinnerSessionId: '',
  lastWinReason: '',
  stats: [],
};

function isDuelPhase(value: unknown): value is DuelPhase {
  return (
    value === 'idle' ||
    value === 'waiting_for_challenger' ||
    value === 'countdown' ||
    value === 'fighting' ||
    value === 'bout_end'
  );
}

function isDuelWinReason(value: unknown): value is DuelWinReason {
  return (
    value === '' ||
    value === 'ko' ||
    value === 'ring_out' ||
    value === 'timeout' ||
    value === 'forfeit'
  );
}

export function extractDuelSnapshot(rawState: RawPalisadeState | undefined): DuelHudSnapshot {
  const d = rawState?.duel;
  if (!d) {
    return DEFAULT_DUEL_SNAPSHOT;
  }
  const queueOrder: string[] = [];
  forEachCollection(
    d.queueOrder,
    (id, idx) => `${id}_${idx}`,
    (id) => {
      if (typeof id === 'string' && id) {
        queueOrder.push(id);
      }
    }
  );
  const stats: DuelPlayerStatsSnapshot[] = [];
  forEachCollection(
    d.stats,
    (entry, idx) => entry.sessionId || String(idx),
    (entry, key) => {
      const sessionId = entry.sessionId || key;
      if (!sessionId) {
        return;
      }
      stats.push({
        sessionId,
        name: entry.name || 'Fighter',
        wins: typeof entry.wins === 'number' ? entry.wins : 0,
        losses: typeof entry.losses === 'number' ? entry.losses : 0,
        streak: typeof entry.streak === 'number' ? entry.streak : 0,
        bestStreak: typeof entry.bestStreak === 'number' ? entry.bestStreak : 0,
        ringOuts: typeof entry.ringOuts === 'number' ? entry.ringOuts : 0,
      });
    }
  );
  return {
    duelPhase: isDuelPhase(d.duelPhase) ? d.duelPhase : 'idle',
    kingSessionId: typeof d.kingSessionId === 'string' ? d.kingSessionId : '',
    challengerSessionId:
      typeof d.challengerSessionId === 'string' ? d.challengerSessionId : '',
    queueOrder,
    boutNumber: typeof d.boutNumber === 'number' ? d.boutNumber : 0,
    phaseTimerSeconds: typeof d.phaseTimerSeconds === 'number' ? d.phaseTimerSeconds : 0,
    matchElapsedSeconds:
      typeof d.matchElapsedSeconds === 'number' ? d.matchElapsedSeconds : 0,
    lastWinnerSessionId:
      typeof d.lastWinnerSessionId === 'string' ? d.lastWinnerSessionId : '',
    lastWinReason: isDuelWinReason(d.lastWinReason) ? d.lastWinReason : '',
    stats,
  };
}

function areDuelSnapshotsEqual(a: DuelHudSnapshot, b: DuelHudSnapshot): boolean {
  if (
    a.duelPhase !== b.duelPhase ||
    a.kingSessionId !== b.kingSessionId ||
    a.challengerSessionId !== b.challengerSessionId ||
    a.boutNumber !== b.boutNumber ||
    a.phaseTimerSeconds !== b.phaseTimerSeconds ||
    a.matchElapsedSeconds !== b.matchElapsedSeconds ||
    a.lastWinnerSessionId !== b.lastWinnerSessionId ||
    a.lastWinReason !== b.lastWinReason ||
    a.queueOrder.length !== b.queueOrder.length ||
    a.stats.length !== b.stats.length
  ) {
    return false;
  }
  for (let i = 0; i < a.queueOrder.length; i += 1) {
    if (a.queueOrder[i] !== b.queueOrder[i]) {
      return false;
    }
  }
  for (let i = 0; i < a.stats.length; i += 1) {
    const sa = a.stats[i];
    const sb = b.stats[i];
    if (
      sa.sessionId !== sb.sessionId ||
      sa.name !== sb.name ||
      sa.wins !== sb.wins ||
      sa.losses !== sb.losses ||
      sa.streak !== sb.streak ||
      sa.bestStreak !== sb.bestStreak ||
      sa.ringOuts !== sb.ringOuts
    ) {
      return false;
    }
  }
  return true;
}

function forEachCollection<T>(
  collection:
    | (Iterable<T> & { forEach?: (cb: (item: T, key: string) => void) => void })
    | undefined,
  getKey: (item: T, index: number) => string,
  cb: (item: T, key: string) => void
): void {
  if (!collection) {
    return;
  }
  if (typeof collection.forEach === 'function') {
    collection.forEach(cb);
    return;
  }
  let idx = 0;
  for (const item of collection) {
    cb(item, getKey(item, idx));
    idx += 1;
  }
}

export function extractWaveSnapshot(rawState: RawPalisadeState | undefined): WaveHudSnapshot {
  const s = rawState?.survivor;
  if (!s) {
    return DEFAULT_WAVE_SNAPSHOT;
  }
  const wavePhase: WavePhase =
    s.wavePhase === 'prep' ||
    s.wavePhase === 'active' ||
    s.wavePhase === 'victory' ||
    s.wavePhase === 'defeat'
      ? s.wavePhase
      : 'idle';
  return {
    waveNumber: typeof s.waveNumber === 'number' ? s.waveNumber : 0,
    wavePhase,
    waveTimerSeconds: typeof s.waveTimerSeconds === 'number' ? s.waveTimerSeconds : 0,
    enemiesRemaining: typeof s.enemiesRemaining === 'number' ? s.enemiesRemaining : 0,
    baseHp: typeof s.baseHp === 'number' ? s.baseHp : 0,
    baseMaxHp: typeof s.baseMaxHp === 'number' ? s.baseMaxHp : 0,
  };
}

export function extractNpcs(room: Room): NpcCombatSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  const out: NpcCombatSnapshot[] = [];
  forEachCollection(
    rawState?.npcs,
    (item, idx) => item.id || String(idx),
    (item, key) => {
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
        kind: role === 'dummy' ? 'training_dummy' : 'npc',
        archetypeId: typeof item.archetypeId === 'string' ? item.archetypeId : undefined,
        role,
        action,
        isBoss: role === 'boss',
        x: typeof item.x === 'number' ? item.x : 0,
        y: typeof item.y === 'number' ? item.y : 0.5,
        z: typeof item.z === 'number' ? item.z : 0,
        rotationY: typeof item.rotationY === 'number' ? item.rotationY : 0,
        hp: typeof item.hp === 'number' ? item.hp : 0,
        maxHp: typeof item.maxHp === 'number' ? item.maxHp : 100,
        alive: item.alive !== false,
      });
    }
  );
  return out;
}

export function extractResources(room: Room): ResourceNodeSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  const out: ResourceNodeSnapshot[] = [];
  forEachCollection(
    rawState?.resources,
    (item, idx) => item.id || String(idx),
    (item, key) => {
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
    }
  );
  return out;
}

export function extractProjectiles(room: Room): ProjectileSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  const out: ProjectileSnapshot[] = [];
  forEachCollection(
    rawState?.projectiles,
    (item, idx) => item.id || String(idx),
    (item, key) => {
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
    }
  );
  return out;
}

export function extractStructures(room: Room): StructureSnapshot[] {
  const rawState = room.state as RawPalisadeState | undefined;
  const structures: StructureSnapshot[] = [];
  forEachCollection(
    rawState?.structures,
    (item, idx) => item.id || String(idx),
    (item, key) => {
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
    }
  );
  structures.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return structures;
}

export function extractPlayers(room: Room): {
  renderPlayers: RenderPlayerCharacter[];
  lobbyPlayers: PlayerBoxSnapshot[];
} {
  const rawState = room.state as RawPalisadeState | undefined;
  const collected: PlayerBoxSnapshot[] = [];
  forEachCollection(
    rawState?.players,
    (player, idx) => player.sessionId || String(idx),
    (player, key) => {
      const sessionId = player.sessionId || key;
      const action: PlayerAction =
        player.action === 'move' || player.action === 'downed' || player.action === 'attack'
          ? player.action
          : 'idle';
      const buildType: CharacterBuildType = isCharacterBuildType(player.buildType)
        ? player.buildType
        : 'regular';
      const loadoutWeaponIds = parseWeaponIdsCsv(player.loadoutWeaponsCsv, buildType);
      const requestedWeaponId = isWeaponId(player.weaponId)
        ? player.weaponId
        : isWeaponStyle(player.weaponStyle)
          ? resolveWeaponDefinition(undefined, player.weaponStyle).id
          : undefined;
      const classSafeWeaponId = sanitizeWeaponIdForClass(buildType, requestedWeaponId);
      const weaponId: WeaponId = loadoutWeaponIds.includes(classSafeWeaponId)
        ? classSafeWeaponId
        : loadoutWeaponIds[0];
      const weaponStyle: WeaponStyle = resolveWeaponDefinition(weaponId).style;
      const appearance: BuildAppearance | undefined =
        player.skinTone || player.clothColor || player.hairColor
          ? {
              skinTone: player.skinTone || '#DCAA82',
              clothColor: player.clothColor || '#7A634B',
              hairColor: player.hairColor || '#3B281E',
              hairAssetKey: player.hairAssetKey || null,
              facialHairAssetKey: player.facialHairAssetKey || null,
            }
          : undefined;
      const gear: BuildGearLoadout | undefined =
        player.helmAssetKey !== undefined ||
        player.bodyAssetKey !== undefined ||
        player.legsAssetKey !== undefined ||
        player.bootsAssetKey !== undefined ||
        player.glovesAssetKey !== undefined ||
        player.beltAssetKey !== undefined ||
        player.capeAssetKey !== undefined
          ? {
              helm: player.helmAssetKey || null,
              body: player.bodyAssetKey || null,
              legs: player.legsAssetKey || null,
              boots: player.bootsAssetKey || null,
              gloves: player.glovesAssetKey || null,
              belt: player.beltAssetKey || null,
              cape: player.capeAssetKey || null,
            }
          : undefined;
      const specialSkillId: SkillId | null = isSkillId(player.specialSkillId)
        ? player.specialSkillId
        : null;
      const pingMs = typeof player.pingMs === 'number' ? player.pingMs : 0;
      const connectionQuality = classifyConnectionQuality(pingMs, false);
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
        weaponId,
        hp,
        maxHp,
        alive,
        spectating: Boolean(player.spectating),
        buildType,
        ...(typeof player.buildName === 'string' && player.buildName
          ? { buildName: player.buildName }
          : {}),
        ...(appearance ? { appearance } : {}),
        ...(gear ? { gear } : {}),
        loadoutWeaponIds,
        specialSkillId,
        ready: Boolean(player.ready),
        hasChosenBuild: Boolean(player.hasChosenBuild),
        pingMs,
        connectionQuality,
        lastInputSeq: typeof player.lastInputSeq === 'number' ? player.lastInputSeq : 0,
        joinOrder: typeof player.joinOrder === 'number' ? player.joinOrder : 0,
        connected: player.connected !== false,
      });
    }
  );

  collected.sort((a, b) => a.joinOrder - b.joinOrder);
  const renderPlayers: RenderPlayerCharacter[] = collected.map((p) => ({
    sessionId: p.sessionId,
    name: p.name,
    color: p.color,
    ...(p.appearance
      ? {
          skinTone: p.appearance.skinTone,
          subligaculumColor: p.appearance.clothColor,
          hairColor: p.appearance.hairColor,
          hairAssetKey: p.appearance.hairAssetKey,
          facialHairAssetKey: p.appearance.facialHairAssetKey,
        }
      : {}),
    ...(p.gear ? { gear: p.gear } : {}),
    ...(p.buildName ? { buildName: p.buildName } : {}),
    ...(p.loadoutWeaponIds ? { loadoutWeaponIds: p.loadoutWeaponIds } : {}),
    specialSkillId: p.specialSkillId ?? null,
    x: p.x,
    y: p.y,
    z: p.z,
    rotationY: p.rotationY,
    vx: p.vx,
    vz: p.vz,
    action: p.action,
    weaponStyle: p.weaponStyle,
    weaponId: p.weaponId,
    hp: p.hp,
    maxHp: p.maxHp,
    alive: p.alive,
    spectating: Boolean(p.spectating),
    buildType: p.buildType,
    lastInputSeq: p.lastInputSeq,
    isLocal: p.sessionId === room.sessionId,
  }));
  return { renderPlayers, lobbyPlayers: collected };
}

/**
 * Computes a structural roster signature intentionally excluding high-frequency
 * ping jitter and connection quality so ping updates stay in the leaf ping store.
 */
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
        `${p.sessionId}:${p.name}:${p.color}:${p.buildType}:${p.buildName ?? ''}:${p.ready ? '1' : '0'}:${p.hasChosenBuild ? '1' : '0'}:${p.hp}:${p.alive ? '1' : '0'}:${p.spectating ? '1' : '0'}:${p.weaponId ?? 'weapon_unarmed'}:${p.specialSkillId ?? ''}:${(p.loadoutWeaponIds ?? []).join(',')}:${p.appearance?.skinTone ?? ''}:${p.appearance?.hairAssetKey ?? ''}:${p.gear?.helm ?? ''}:${p.gear?.body ?? ''}:${p.gear?.cape ?? ''}`
    )
    .join('|');
  return `${gameName}::${phase}::${hostSessionId}::${mapId}::${gameMode}::${playerPart}`;
}

export function toBuildRejectedPayload(raw: unknown): BuildRejectedEventPayload {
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

export function toChatMessagePayload(raw: unknown): ChatMessageEventPayload | null {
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

function computeRawNpcsSignature(room: Room): string {
  const rawState = room.state as RawPalisadeState | undefined;
  const parts: string[] = [];
  forEachCollection(
    rawState?.npcs,
    (item, idx) => item.id || String(idx),
    (item, key) => {
      const id = item.id || key;
      if (!id) {
        return;
      }
      parts.push(
        `${id}:${item.x ?? 0}:${item.y ?? 0}:${item.z ?? 0}:${item.rotationY ?? 0}:${item.hp ?? 0}:${item.alive === false ? 0 : 1}:${item.action ?? ''}`
      );
    }
  );
  return parts.join('|');
}

function computeRawStructuresSignatures(room: Room): {
  layoutSig: string;
  fullSig: string;
} {
  const rawState = room.state as RawPalisadeState | undefined;
  const layoutParts: string[] = [];
  const fullParts: string[] = [];
  forEachCollection(
    rawState?.structures,
    (item, idx) => item.id || String(idx),
    (item, key) => {
      const id = item.id || key;
      if (!id || !item.structureId) {
        return;
      }
      const base = `${id}:${item.structureId}:${item.x ?? 0}:${item.z ?? 0}:${item.rotationY ?? 0}:${item.interactionState ?? ''}`;
      layoutParts.push(base);
      fullParts.push(`${base}:${item.hp ?? ''}`);
    }
  );
  return { layoutSig: layoutParts.join('|'), fullSig: fullParts.join('|') };
}

function buildResourcesSignature(mapId: string, resources: ResourceNodeSnapshot[]): string {
  return `${mapId}::${resources.map((r) => `${r.id}:${r.remaining}`).join('|')}`;
}

/**
 * Decouples Colyseus 20 Hz delta patches from React state by dispatching world
 * slices directly to GameEngine and routing high-frequency HUD telemetry (wave
 * countdown, ping jitter) through referentially stable external micro-stores.
 */
export class RoomBridge {
  private rosterSig = '';
  private structuresLayoutSig = '';
  private structuresFullSig = '';
  private npcsSig = '';
  private lastProjectileCount = -1;
  private resourcesSig = '';
  private lastWavePhase: WavePhase = 'idle';
  private lastWaveNumber = 0;

  private waveSnapshot: WaveHudSnapshot = DEFAULT_WAVE_SNAPSHOT;
  private pingSnapshot: PingHudSnapshot = DEFAULT_PING_SNAPSHOT;
  private duelSnapshot: DuelHudSnapshot = DEFAULT_DUEL_SNAPSHOT;
  private readonly waveListeners = new Set<() => void>();
  private readonly pingListeners = new Set<() => void>();
  private readonly duelListeners = new Set<() => void>();

  readonly subscribeWave = (listener: () => void): (() => void) => {
    this.waveListeners.add(listener);
    return () => {
      this.waveListeners.delete(listener);
    };
  };

  readonly getWaveSnapshot = (): WaveHudSnapshot => this.waveSnapshot;

  readonly subscribePing = (listener: () => void): (() => void) => {
    this.pingListeners.add(listener);
    return () => {
      this.pingListeners.delete(listener);
    };
  };

  readonly getPingSnapshot = (): PingHudSnapshot => this.pingSnapshot;

  readonly subscribeDuel = (listener: () => void): (() => void) => {
    this.duelListeners.add(listener);
    return () => {
      this.duelListeners.delete(listener);
    };
  };

  readonly getDuelSnapshot = (): DuelHudSnapshot => this.duelSnapshot;

  reset(): void {
    this.rosterSig = '';
    this.structuresLayoutSig = '';
    this.structuresFullSig = '';
    this.npcsSig = '';
    this.lastProjectileCount = -1;
    this.resourcesSig = '';
    this.lastWavePhase = 'idle';
    this.lastWaveNumber = 0;
    this.setWaveSnapshot(DEFAULT_WAVE_SNAPSHOT);
    this.setPingSnapshot(DEFAULT_PING_SNAPSHOT);
    this.setDuelSnapshot(DEFAULT_DUEL_SNAPSHOT);
  }

  sync(room: Room, forceRosterSync: boolean, callbacks: RoomBridgeCallbacks): void {
    const rawState = room.state as RawPalisadeState | undefined;
    const gameName = rawState?.gameName || 'Palisade Outpost';
    const hostSessionId = rawState?.hostSessionId || '';
    const mapId = rawState?.mapId || DEFAULT_GAME_MAP_ID;
    const gameMode: GameModeId = isGameModeId(rawState?.gameMode)
      ? rawState.gameMode
      : DEFAULT_GAME_MODE;
    const phase: RoomPhase = rawState?.phase === 'playing' ? 'playing' : 'lobby';
    const roundNumber =
      typeof rawState?.roundNumber === 'number' ? rawState.roundNumber : 1;

    const { renderPlayers, lobbyPlayers } = extractPlayers(room);
    callbacks.dispatchViewport({ type: 'world/playersSynced', players: renderPlayers });

    const localSnap = lobbyPlayers.find((p) => p.sessionId === room.sessionId);
    if (localSnap) {
      this.setPingSnapshot({
        pingMs: localSnap.pingMs,
        connectionQuality: localSnap.connectionQuality,
      });
    }

    const resources = extractResources(room);
    const nextResourcesSig = buildResourcesSignature(mapId, resources);
    if (forceRosterSync || nextResourcesSig !== this.resourcesSig) {
      this.resourcesSig = nextResourcesSig;
      callbacks.dispatchViewport({ type: 'world/mapSynced', mapId, resources });
      callbacks.onResourcesSynced(resources);
    }

    const { layoutSig: nextStructLayoutSig, fullSig: nextStructFullSig } =
      computeRawStructuresSignatures(room);
    if (forceRosterSync || nextStructFullSig !== this.structuresFullSig) {
      const layoutChanged =
        forceRosterSync || nextStructLayoutSig !== this.structuresLayoutSig;
      this.structuresLayoutSig = nextStructLayoutSig;
      this.structuresFullSig = nextStructFullSig;
      const structures = extractStructures(room);
      callbacks.dispatchViewport({
        type: 'world/structuresSynced',
        structures,
        layoutChanged,
      });
      callbacks.onStructuresSynced(structures);
    }

    const projectiles = extractProjectiles(room);
    if (projectiles.length > 0 || this.lastProjectileCount !== 0) {
      this.lastProjectileCount = projectiles.length;
      callbacks.dispatchViewport({ type: 'world/projectilesSynced', projectiles });
    }

    const nextNpcsSig = computeRawNpcsSignature(room);
    if (forceRosterSync || nextNpcsSig !== this.npcsSig) {
      this.npcsSig = nextNpcsSig;
      callbacks.dispatchViewport({ type: 'world/npcsSynced', npcs: extractNpcs(room) });
    }

    const nextWave = extractWaveSnapshot(rawState);
    this.setWaveSnapshot(nextWave);
    const nextDuel = extractDuelSnapshot(rawState);
    this.setDuelSnapshot(nextDuel);
    if (
      forceRosterSync ||
      nextWave.wavePhase !== this.lastWavePhase ||
      nextWave.waveNumber !== this.lastWaveNumber
    ) {
      this.lastWavePhase = nextWave.wavePhase;
      this.lastWaveNumber = nextWave.waveNumber;
      callbacks.onWavePhaseChanged(nextWave.wavePhase, nextWave.waveNumber, nextWave.baseHp);
    }

    const nextRosterSig = buildRosterSignature(
      gameName,
      phase,
      hostSessionId,
      mapId,
      gameMode,
      lobbyPlayers
    );
    if (forceRosterSync || nextRosterSig !== this.rosterSig) {
      this.rosterSig = nextRosterSig;
      callbacks.onRosterSynced({
        gameName,
        phase,
        hostSessionId,
        mapId,
        gameMode,
        roundNumber,
        players: renderPlayers,
        lobbyPlayers,
      });
    }
  }

  private setWaveSnapshot(next: WaveHudSnapshot): void {
    const prev = this.waveSnapshot;
    if (
      prev.waveNumber === next.waveNumber &&
      prev.wavePhase === next.wavePhase &&
      prev.waveTimerSeconds === next.waveTimerSeconds &&
      prev.enemiesRemaining === next.enemiesRemaining &&
      prev.baseHp === next.baseHp &&
      prev.baseMaxHp === next.baseMaxHp
    ) {
      return;
    }
    this.waveSnapshot = next;
    for (const listener of this.waveListeners) {
      listener();
    }
  }

  private setPingSnapshot(next: PingHudSnapshot): void {
    const prev = this.pingSnapshot;
    if (
      prev.pingMs === next.pingMs &&
      prev.connectionQuality === next.connectionQuality
    ) {
      return;
    }
    this.pingSnapshot = next;
    for (const listener of this.pingListeners) {
      listener();
    }
  }

  private setDuelSnapshot(next: DuelHudSnapshot): void {
    if (areDuelSnapshotsEqual(this.duelSnapshot, next)) {
      return;
    }
    this.duelSnapshot = next;
    for (const listener of this.duelListeners) {
      listener();
    }
  }
}
