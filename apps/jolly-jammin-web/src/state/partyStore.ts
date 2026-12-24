import {
  CLOSE_CODES,
  CONNECTION_HEALTH,
  MESSAGE_TYPES,
  MINIGAME_IDS,
  TIMINGS,
  isCharacterId,
  normalizeGameSettings,
  normalizeTournamentPlaylist,
  type CharacterId,
  type ConnectionHealth,
  type ErrorPayload,
  type FeastPlayerSnapshot,
  type GameEvent,
  type GameSettingsValues,
  type KickedPayload,
  type MinigameId,
  type PartyPhase,
  type PingPayload,
  type PlacementEntry,
  type PlayerInputPayload,
  type PongPayload,
  type RacerSnapshot,
  type SetAutoRetryPayload,
  type SetGameSettingPayload,
  type SetModePayload,
} from '@average.dev/jolly-jammin-shared';
import type { PartyRoom } from '../network/colyseusClient';
import { TransformBuffer } from './transformBuffer';

export interface PlayerView {
  sessionId: string;
  name: string;
  characterId: CharacterId | '';
  isReady: boolean;
  isLeader: boolean;
  connected: boolean;
  connectionHealth: ConnectionHealth;
  assetsLoaded: boolean;
  active: boolean;
  joinOrder: number;
  progress: number;
  /** Sleigh Race summary (rarely changing fields only). */
  racer?: RacerSummary | null;
  /** Feast Square summary. */
  feast?: FeastPlayerSnapshot | null;
}

export function readFeastSnapshot(f: any): FeastPlayerSnapshot {
  return {
    score: Number(f.score ?? 0),
    tier: Number(f.tier ?? 1),
    dashLeft: Number(f.dashLeft ?? 0),
    dashCooldownLeft: Number(f.dashCooldownLeft ?? 0),
    buffLeft: Number(f.buffLeft ?? 0),
  };
}

export interface RacerSummary {
  lap: number;
  place: number;
  item: string;
  itemCharges: number;
  finishTime: number;
}

export function readRacerSnapshot(r: any): RacerSnapshot {
  return {
    lap: Number(r.lap),
    place: Number(r.place),
    item: String(r.item),
    itemCharges: Number(r.itemCharges),
    speed: Number(r.speed),
    driftDir: Number(r.driftDir),
    driftCharge: Number(r.driftCharge),
    boostLeft: Number(r.boostLeft),
    boostPower: Number(r.boostPower),
    spinLeft: Number(r.spinLeft),
    invincibleLeft: Number(r.invincibleLeft),
    shieldLeft: Number(r.shieldLeft),
    bellLeft: Number(r.bellLeft),
    finishTime: Number(r.finishTime),
    steer: Number(r.steer),
    kickX: Number(r.kickX),
    kickZ: Number(r.kickZ),
  };
}

export interface PauseView {
  paused: boolean;
  pausedBySessionId: string;
  pausedByName: string;
  secondsRemaining: number;
  resumeCountdown: number;
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected';

export interface PartySnapshot {
  status: ConnectionStatus;
  roomId: string;
  selfSessionId: string;
  /** Set when the party ended for this client: kicked, disbanded or connection lost. */
  endedReason: string | null;
  lobbyName: string;
  phase: PartyPhase;
  modeKind: 'tournament' | 'single';
  singleMinigameId: string;
  tournamentMinigameIds: MinigameId[];
  gameSettings: GameSettingsValues;
  autoRetryEnabled: boolean;
  autoRetryDelaySeconds: number;
  currentMinigameId: string;
  roundIndex: number;
  roundCount: number;
  /** Whole seconds remaining in the current countdown/results phase. */
  phaseSeconds: number;
  /** Whole seconds elapsed in the round. */
  roundSeconds: number;
  pause: PauseView;
  players: PlayerView[];
  scores: Record<string, number>;
  lastPlacements: PlacementEntry[];
  self: PlayerView | null;
  isLeader: boolean;
}

export const INITIAL_SNAPSHOT: PartySnapshot = {
  status: 'idle',
  roomId: '',
  selfSessionId: '',
  endedReason: null,
  lobbyName: '',
  phase: 'lobby',
  modeKind: 'tournament',
  singleMinigameId: '',
  tournamentMinigameIds: [...MINIGAME_IDS],
  gameSettings: {},
  autoRetryEnabled: false,
  autoRetryDelaySeconds: TIMINGS.defaultAutoRetrySeconds,
  currentMinigameId: '',
  roundIndex: 0,
  roundCount: 0,
  phaseSeconds: 0,
  roundSeconds: 0,
  pause: {
    paused: false,
    pausedBySessionId: '',
    pausedByName: '',
    secondsRemaining: 0,
    resumeCountdown: 0,
  },
  players: [],
  scores: {},
  lastPlacements: [],
  self: null,
  isLeader: false,
};

type Listener = () => void;
type EventListener = (event: GameEvent) => void;
type ToastListener = (message: string) => void;

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapValues<T>(collection: any): T[] {
  const out: T[] = [];
  if (!collection) return out;
  if (typeof collection.forEach === 'function') {
    collection.forEach((value: T) => out.push(value));
  }
  return out;
}

function mapEntries<T>(collection: any): [string, T][] {
  const out: [string, T][] = [];
  if (!collection) return out;
  if (typeof collection.forEach === 'function') {
    collection.forEach((value: T, key: string) => out.push([key, value]));
  }
  return out;
}

export function buildSnapshot(
  state: any,
  base: Pick<PartySnapshot, 'status' | 'roomId' | 'selfSessionId' | 'endedReason'>
): PartySnapshot {
  const players: PlayerView[] = mapValues<any>(state.players)
    .map((p) => ({
      sessionId: p.sessionId as string,
      name: p.name as string,
      characterId: (isCharacterId(p.characterId) ? p.characterId : '') as CharacterId | '',
      isReady: Boolean(p.isReady),
      isLeader: Boolean(p.isLeader),
      connected: Boolean(p.connected),
      connectionHealth:
        p.connectionHealth === 'slow' || p.connectionHealth === 'reconnecting'
          ? (p.connectionHealth as ConnectionHealth)
          : p.connected
            ? 'healthy'
            : 'reconnecting',
      assetsLoaded: Boolean(p.assetsLoaded),
      active: Boolean(p.active),
      joinOrder: Number(p.joinOrder),
      progress: Math.round(Number(p.progress) * 100) / 100,
      racer: p.racer
        ? {
            lap: Number(p.racer.lap),
            place: Number(p.racer.place),
            item: String(p.racer.item),
            itemCharges: Number(p.racer.itemCharges),
            finishTime: Math.round(Number(p.racer.finishTime) * 10) / 10,
          }
        : null,
      feast: p.feast
        ? {
            score: Number(p.feast.score ?? 0),
            tier: Number(p.feast.tier ?? 1),
            dashLeft: Math.round(Number(p.feast.dashLeft ?? 0) * 10) / 10,
            dashCooldownLeft: Math.round(Number(p.feast.dashCooldownLeft ?? 0) * 10) / 10,
            buffLeft: Math.round(Number(p.feast.buffLeft ?? 0) * 10) / 10,
          }
        : null,
    }))
    .sort((a, b) => a.joinOrder - b.joinOrder);

  const scores: Record<string, number> = {};
  for (const [key, value] of mapEntries<number>(state.scores)) scores[key] = Number(value);

  const lastPlacements: PlacementEntry[] = [];
  const raw: string[] = [];
  if (state.lastPlacements && typeof state.lastPlacements.forEach === 'function') {
    state.lastPlacements.forEach((v: string) => raw.push(v));
  }
  for (const entry of raw) {
    const [sessionId, placement, points] = entry.split(':');
    lastPlacements.push({ sessionId, placement: Number(placement), points: Number(points) });
  }

  const self = players.find((p) => p.sessionId === base.selfSessionId) ?? null;
  const pause = state.pause ?? {};

  const rawTournament: string[] = [];
  if (state.tournamentMinigameIds && typeof state.tournamentMinigameIds.forEach === 'function') {
    state.tournamentMinigameIds.forEach((v: string) => rawTournament.push(v));
  } else if (Array.isArray(state.tournamentMinigameIds)) {
    rawTournament.push(...state.tournamentMinigameIds);
  }
  const normalizedTournament = normalizeTournamentPlaylist(rawTournament);
  const tournamentMinigameIds =
    normalizedTournament.length > 0 ? normalizedTournament : [...MINIGAME_IDS];
  const rawAutoDelay = Number(state.autoRetryDelaySeconds);
  const autoRetryDelaySeconds = Number.isFinite(rawAutoDelay)
    ? Math.max(TIMINGS.minAutoRetrySeconds, Math.min(TIMINGS.maxAutoRetrySeconds, Math.round(rawAutoDelay)))
    : TIMINGS.defaultAutoRetrySeconds;

  const rawGameSettings: Record<string, string> = {};
  for (const [key, value] of mapEntries<string>(state.gameSettings)) {
    rawGameSettings[key] = String(value);
  }
  const gameSettings = normalizeGameSettings(rawGameSettings);

  return {
    ...base,
    lobbyName: state.lobbyName,
    phase: state.phase,
    modeKind: state.modeKind === 'single' ? 'single' : 'tournament',
    singleMinigameId: state.singleMinigameId,
    tournamentMinigameIds,
    gameSettings,
    autoRetryEnabled: Boolean(state.autoRetryEnabled),
    autoRetryDelaySeconds,
    currentMinigameId: state.currentMinigameId,
    roundIndex: Number(state.roundIndex),
    roundCount: Number(state.roundCount),
    phaseSeconds: Math.ceil(Number(state.phaseTimer)),
    roundSeconds: Math.floor(Number(state.roundElapsed)),
    pause: {
      paused: Boolean(pause.paused),
      pausedBySessionId: pause.pausedBySessionId ?? '',
      pausedByName: pause.pausedByName ?? '',
      secondsRemaining: Math.ceil(Number(pause.secondsRemaining ?? 0)),
      resumeCountdown: Math.ceil(Number(pause.resumeCountdown ?? 0)),
    },
    players,
    scores,
    lastPlacements,
    self,
    isLeader: Boolean(self?.isLeader),
  };
}

/**
 * Bridges a Colyseus room to React and to the render loop.
 *
 * - UI state: an immutable `PartySnapshot` published through `subscribe/getSnapshot` (works with
 *   `useSyncExternalStore`). It only changes when something UI-relevant changes.
 * - Render state: `transforms` holds per-frame interpolation buffers outside React.
 * - Events: discrete server events fan out to `onGameEvent` listeners (effects, sounds).
 */
export class PartyStore {
  readonly transforms = new TransformBuffer();
  private snapshot: PartySnapshot = INITIAL_SNAPSHOT;
  private snapshotKey = '';
  private room: PartyRoom | null = null;
  private readonly listeners = new Set<Listener>();
  private readonly eventListeners = new Set<EventListener>();
  private readonly toastListeners = new Set<ToastListener>();
  private inputSeq = 0;
  private lastSentInput: PlayerInputPayload | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastRttMs: number | undefined = undefined;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): PartySnapshot => this.snapshot;

  onGameEvent(listener: EventListener): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  onToast(listener: ToastListener): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }

  get reconnectionToken(): string | null {
    return this.room?.reconnectionToken ?? null;
  }

  /** Attaches the store to a joined room. Safe to call once per room. */
  attach(room: PartyRoom): void {
    this.detach();
    this.room = room;
    this.setSnapshot({
      ...INITIAL_SNAPSHOT,
      status: 'connected',
      roomId: room.roomId,
      selfSessionId: room.sessionId,
    });

    room.onStateChange((state: any) => this.handleState(state));
    room.onMessage(MESSAGE_TYPES.GAME_EVENT, (event: GameEvent) => {
      this.eventListeners.forEach((l) => l(event));
    });
    room.onMessage(MESSAGE_TYPES.PONG, (payload: PongPayload) => {
      if (typeof payload?.sentAt === 'number' && Number.isFinite(payload.sentAt)) {
        this.lastRttMs = Math.max(0, Math.round(performance.now() - payload.sentAt));
      }
    });
    room.onMessage(MESSAGE_TYPES.ERROR, (payload: ErrorPayload) => {
      this.toastListeners.forEach((l) => l(payload.message));
    });
    room.onMessage(MESSAGE_TYPES.KICKED, (payload: KickedPayload) => {
      this.end(payload.reason || 'You were removed from the party.');
    });
    room.onMessage(MESSAGE_TYPES.PARTY_DISBANDED, () => {
      this.end('The party leader disbanded the party.');
    });
    room.onLeave((code: number) => {
      if (this.snapshot.endedReason) return;
      this.setSnapshot({
        ...this.snapshot,
        status: 'disconnected',
        endedReason: code === 1000 || code === CLOSE_CODES.CONSENTED ? 'You left the party.' : 'Connection to the party was lost.',
      });
    });
    if (room.state) this.handleState(room.state);
    this.startHeartbeat();
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    const sendPing = (): void => {
      if (!this.room) return;
      const payload: PingPayload = {
        sentAt: performance.now(),
        rttMs: this.lastRttMs,
      };
      this.send(MESSAGE_TYPES.PING, payload);
    };
    sendPing();
    this.pingTimer = setInterval(sendPing, CONNECTION_HEALTH.pingIntervalMs);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.lastRttMs = undefined;
  }

  detach(): void {
    this.stopHeartbeat();
    const room = this.room;
    this.room = null;
    this.transforms.clear();
    this.snapshotKey = '';
    this.inputSeq = 0;
    this.lastSentInput = null;
    if (room) {
      try {
        room.removeAllListeners();
      } catch {
        /* ignore */
      }
    }
    this.snapshot = INITIAL_SNAPSHOT;
    this.listeners.forEach((l) => l());
  }

  async leave(): Promise<void> {
    const room = this.room;
    this.room = null;
    if (room) {
      try {
        await room.leave(true);
      } catch {
        /* already closed */
      }
    }
    this.detach();
  }

  private end(reason: string): void {
    this.setSnapshot({ ...this.snapshot, status: 'disconnected', endedReason: reason });
  }

  private handleState(state: any): void {
    const now = performance.now() / 1000;
    const seen = new Set<string>();
    state.players?.forEach((p: any, id: string) => {
      seen.add(`p:${id}`);
      this.transforms.push(`p:${id}`, {
        t: now,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.rotY,
        vx: p.vx,
        vz: p.vz,
        anim: p.anim,
        state: '',
        stateTimer: 0,
        lastInputSeq: p.lastInputSeq,
        active: p.active,
        racer: p.racer ? readRacerSnapshot(p.racer) : undefined,
        feast: p.feast ? readFeastSnapshot(p.feast) : undefined,
      });
    });
    state.entities?.forEach((e: any, id: string) => {
      seen.add(`e:${id}`);
      this.transforms.push(`e:${id}`, {
        t: now,
        x: e.x,
        y: e.y,
        z: e.z,
        rotY: e.rotY,
        vx: 0,
        vz: 0,
        anim: '',
        state: e.state,
        stateTimer: e.stateTimer,
        kind: String(e.kind ?? ''),
        lastInputSeq: 0,
        active: true,
      });
    });
    for (const id of this.transforms.ids()) {
      if (!seen.has(id)) this.transforms.remove(id);
    }

    const next = buildSnapshot(state, {
      status: this.snapshot.status === 'disconnected' ? 'disconnected' : 'connected',
      roomId: this.snapshot.roomId,
      selfSessionId: this.snapshot.selfSessionId,
      endedReason: this.snapshot.endedReason,
    });
    this.setSnapshot(next);
  }

  private setSnapshot(next: PartySnapshot): void {
    const key = JSON.stringify(next);
    if (key === this.snapshotKey) return;
    this.snapshotKey = key;
    this.snapshot = next;
    this.listeners.forEach((l) => l());
  }

  // ---- actions ----
  private send(type: string, payload?: unknown): void {
    this.room?.send(type, payload);
  }

  selectCharacter(characterId: CharacterId): void {
    this.send(MESSAGE_TYPES.SELECT_CHARACTER, { characterId });
  }
  setReady(ready: boolean): void {
    this.send(MESSAGE_TYPES.SET_READY, { ready });
  }
  setMode(mode: SetModePayload): void {
    this.send(MESSAGE_TYPES.SET_MODE, mode);
  }
  setGameSetting(payload: SetGameSettingPayload): void {
    this.send(MESSAGE_TYPES.SET_GAME_SETTING, payload);
  }
  startParty(): void {
    this.send(MESSAGE_TYPES.START_PARTY);
  }
  tryAgain(): void {
    this.send(MESSAGE_TYPES.TRY_AGAIN);
  }
  setAutoRetry(enabled: boolean, delaySeconds?: number): void {
    const payload: SetAutoRetryPayload = { enabled };
    if (typeof delaySeconds === 'number' && Number.isFinite(delaySeconds)) {
      payload.delaySeconds = Math.max(
        TIMINGS.minAutoRetrySeconds,
        Math.min(TIMINGS.maxAutoRetrySeconds, Math.round(delaySeconds)),
      );
    }
    this.send(MESSAGE_TYPES.SET_AUTO_RETRY, payload);
  }
  kickPlayer(sessionId: string): void {
    this.send(MESSAGE_TYPES.KICK_PLAYER, { sessionId });
  }
  transferLeader(sessionId: string): void {
    this.send(MESSAGE_TYPES.TRANSFER_LEADER, { sessionId });
  }
  disbandParty(): void {
    this.send(MESSAGE_TYPES.DISBAND_PARTY);
  }
  endGame(): void {
    this.send(MESSAGE_TYPES.END_GAME);
  }
  reportAssetsLoaded(): void {
    this.send(MESSAGE_TYPES.ASSETS_LOADED);
  }
  pauseGame(): void {
    this.send(MESSAGE_TYPES.PAUSE_GAME);
  }
  resumeGame(): void {
    this.send(MESSAGE_TYPES.RESUME_GAME);
  }
  returnToLobby(): void {
    this.send(MESSAGE_TYPES.RETURN_TO_LOBBY);
  }

  /**
   * Sends an input frame. The caller owns sequence numbering through `nextInputSeq()`.
   * Duplicate idle frames are skipped to save bandwidth.
   */
  nextInputSeq(): number {
    this.inputSeq += 1;
    return this.inputSeq;
  }

  sendInput(input: PlayerInputPayload, force = false): void {
    const prev = this.lastSentInput;
    const unchanged =
      prev &&
      prev.moveX === input.moveX &&
      prev.moveZ === input.moveZ &&
      prev.jump === input.jump &&
      prev.push === input.push;
    const idle = !input.moveX && !input.moveZ && !input.jump && !input.push;
    if (!force && unchanged && idle) return;
    this.lastSentInput = input;
    this.send(MESSAGE_TYPES.INPUT, input);
  }
}
