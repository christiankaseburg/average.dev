import {
  CONNECTION_HEALTH,
  MAX_LOBBY_NAME_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MIN_PLAYERS,
  SIM_DT,
  TIMINGS,
  gameSettingCompositeKey,
  getTournamentPlaylist,
  isCharacterId,
  isMinigameId,
  isValidMinigameSetting,
  mergeScores,
  normalizeTournamentPlaylist,
  placementsToEntries,
  resolveGameSetting,
  type GameEvent,
  type GameSettingsValues,
  type MinigameId,
  type PartyPhase,
  type PlayerInputPayload,
  type SetAutoRetryPayload,
  type SetGameSettingPayload,
  type SetModePayload,
} from '@average.dev/jolly-jammin-shared';
import { PlayerSimulation } from '../minigames/PlayerSimulation';
import type { Minigame, MinigameContext } from '../minigames/Minigame';
import { createMinigame } from '../minigames/registry';
import { PartyState, PlayerState } from '../rooms/schema/PartyState';
import { createRng, type Rng } from './random';

export interface PartyDeps {
  /** Broadcast a gameplay event to every client. */
  emit(event: GameEvent): void;
  /** Send an error/info message to a single client. */
  sendError(sessionId: string, message: string): void;
  /** Remove a client from the room with a reason. */
  kick(sessionId: string, reason: string): void;
  /** Disband the whole party (disconnect everyone). */
  disband(): void;
  /** Called whenever lobby-visible data changed (for room metadata). */
  onChange(): void;
}

/** Per-tick dt is clamped to avoid giant physics steps after server hiccups. */
const MAX_DT = 0.1;

/**
 * Pure game-flow controller for a party. It owns the phase machine, lobby rules, tournament
 * flow, pause handling and the active minigame. It has no dependency on the Colyseus runtime
 * (only on schema classes), which keeps it fully unit-testable; `PartyRoom` is a thin adapter.
 */
export class PartyController {
  readonly sim: PlayerSimulation;
  private minigame: Minigame | null = null;
  private rng: Rng = Math.random;
  private joinCounter = 0;
  private playlist: MinigameId[] = [];
  private totals: Record<string, number> = {};
  /** Wall-clock-like seconds (advances even while paused). */
  private clock = 0;
  private readonly pauseCooldownUntil = new Map<string, number>();
  private readonly lastSeenAt = new Map<string, number>();
  private lastCountdownValue = -1;
  private roundSeedCounter = 1;

  constructor(
    readonly state: PartyState,
    private readonly deps: PartyDeps,
    private readonly seedBase = Date.now()
  ) {
    this.sim = new PlayerSimulation(state, (event) => deps.emit(event));
  }

  // ---------------------------------------------------------------- lobby

  static sanitizeName(raw: unknown, fallback: string): string {
    const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
    return (text || fallback).slice(0, MAX_NAME_LENGTH);
  }

  static sanitizeLobbyName(raw: unknown, fallback: string): string {
    const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
    return (text || fallback).slice(0, MAX_LOBBY_NAME_LENGTH);
  }

  canJoin(): boolean {
    return this.state.phase === 'lobby' && this.state.players.size < MAX_PLAYERS;
  }

  addPlayer(sessionId: string, rawName: unknown): PlayerState {
    const player = new PlayerState();
    player.sessionId = sessionId;
    this.joinCounter += 1;
    player.joinOrder = this.joinCounter % 256;
    player.name = PartyController.sanitizeName(rawName, `Player ${this.joinCounter}`);
    player.isLeader = this.state.players.size === 0;
    player.connectionHealth = 'healthy';
    this.lastSeenAt.set(sessionId, this.clock);
    this.state.players.set(sessionId, player);
    this.deps.onChange();
    return player;
  }

  /** Players with a live connection (excludes seats held open for reconnection). */
  get connectedCount(): number {
    let count = 0;
    this.state.players.forEach((p) => {
      if (p.connected) count += 1;
    });
    return count;
  }

  get leader(): PlayerState | undefined {
    return this.findLeader();
  }

  private findLeader(): PlayerState | undefined {
    let found: PlayerState | undefined;
    this.state.players.forEach((p) => {
      if (p.isLeader) found = p;
    });
    return found;
  }

  private isLeader(sessionId: string): boolean {
    return Boolean(this.state.players.get(sessionId)?.isLeader);
  }

  markDisconnected(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    player.connected = false;
    player.connectionHealth = 'reconnecting';
    this.sim.clearInput(sessionId);
    this.deps.onChange();
  }

  markReconnected(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    player.connected = true;
    player.connectionHealth = 'healthy';
    this.lastSeenAt.set(sessionId, this.clock);
    this.deps.onChange();
  }

  recordPing(sessionId: string, rttMs?: number): void {
    const player = this.state.players.get(sessionId);
    if (!player || !player.connected) return;
    this.lastSeenAt.set(sessionId, this.clock);
    player.connectionHealth =
      typeof rttMs === 'number' && Number.isFinite(rttMs) && rttMs >= CONNECTION_HEALTH.slowRttMs
        ? 'slow'
        : 'healthy';
  }

  private refreshConnectionHealth(): void {
    const staleSec = CONNECTION_HEALTH.staleMs / 1000;
    const slowSec = staleSec * 0.55;
    this.state.players.forEach((p, id) => {
      if (!p.connected) {
        p.connectionHealth = 'reconnecting';
        return;
      }
      const lastSeen = this.lastSeenAt.get(id);
      if (lastSeen === undefined) {
        this.lastSeenAt.set(id, this.clock);
        return;
      }
      const age = this.clock - lastSeen;
      if (age >= staleSec) {
        p.connectionHealth = 'reconnecting';
      } else if (age >= slowSec && p.connectionHealth === 'healthy') {
        p.connectionHealth = 'slow';
      }
    });
  }

  removePlayer(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    const wasLeader = player.isLeader;
    const phase = this.state.phase;
    const roundLive =
      this.minigame !== null && (phase === 'loading' || phase === 'countdown' || phase === 'playing');
    if (roundLive) this.minigame?.onPlayerLeave?.(this.context(), sessionId);
    this.state.players.delete(sessionId);
    this.sim.remove(sessionId);
    delete this.totals[sessionId];
    this.state.scores.delete(sessionId);
    this.pauseCooldownUntil.delete(sessionId);
    this.lastSeenAt.delete(sessionId);

    if (this.state.pause.paused && this.state.pause.pausedBySessionId === sessionId) {
      this.beginResumeCountdown();
    }
    if (wasLeader) this.migrateLeader();
    if (this.state.players.size === 0) {
      this.resetToLobby();
    }
    this.deps.onChange();
  }

  private migrateLeader(): void {
    let next: PlayerState | undefined;
    this.state.players.forEach((p) => {
      if (!next || p.joinOrder < next.joinOrder) next = p;
    });
    if (next) next.isLeader = true;
  }

  selectCharacter(sessionId: string, characterId: unknown): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    if (this.state.phase !== 'lobby') return this.deps.sendError(sessionId, 'Characters can only be changed in the lobby.');
    if (!isCharacterId(characterId)) return this.deps.sendError(sessionId, 'Unknown character.');
    if (player.characterId === characterId) return;
    let takenBy: PlayerState | undefined;
    this.state.players.forEach((p) => {
      if (p.sessionId !== sessionId && p.characterId === characterId) takenBy = p;
    });
    if (takenBy) {
      return this.deps.sendError(sessionId, `${takenBy.name} already picked that character.`);
    }
    player.characterId = characterId;
    player.isReady = false;
    this.deps.onChange();
  }

  setReady(sessionId: string, ready: unknown): void {
    const player = this.state.players.get(sessionId);
    if (!player || this.state.phase !== 'lobby') return;
    const next = Boolean(ready);
    if (next && !player.characterId) {
      return this.deps.sendError(sessionId, 'Pick a character before getting ready.');
    }
    player.isReady = next;
    this.deps.onChange();
  }

  setMode(sessionId: string, payload: SetModePayload | undefined): void {
    if (this.state.phase !== 'lobby') return;
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can choose the game.');
    }
    if (payload?.kind === 'tournament') {
      if (payload.minigameIds !== undefined) {
        const normalized = normalizeTournamentPlaylist(payload.minigameIds);
        if (normalized.length === 0) {
          return this.deps.sendError(sessionId, 'Pick at least one game for the tournament.');
        }
        this.state.tournamentMinigameIds.splice(0, this.state.tournamentMinigameIds.length, ...normalized);
      } else if (this.state.tournamentMinigameIds.length === 0) {
        const defaults = getTournamentPlaylist();
        this.state.tournamentMinigameIds.splice(0, 0, ...defaults);
      }
      this.state.modeKind = 'tournament';
      this.state.singleMinigameId = '';
    } else if (payload?.kind === 'single' && isMinigameId(payload.minigameId)) {
      this.state.modeKind = 'single';
      this.state.singleMinigameId = payload.minigameId;
    } else {
      return this.deps.sendError(sessionId, 'Unknown game mode.');
    }
    // A mode change un-readies everyone so nobody starts a game they didn't agree to.
    this.state.players.forEach((p) => {
      p.isReady = false;
    });
    this.deps.onChange();
  }

  private readGameSettings(): GameSettingsValues {
    const out: GameSettingsValues = {};
    this.state.gameSettings.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }

  /** Leader-only: updates a validated per-minigame lobby setting and un-readies players. */
  setGameSetting(sessionId: string, payload: SetGameSettingPayload | undefined): void {
    if (this.state.phase !== 'lobby') return;
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can change game settings.');
    }
    if (!payload || !isValidMinigameSetting(payload.minigameId, payload.key, payload.value)) {
      return this.deps.sendError(sessionId, 'Unknown game setting.');
    }
    this.state.gameSettings.set(
      gameSettingCompositeKey(payload.minigameId, payload.key),
      payload.value
    );
    this.state.players.forEach((p) => {
      p.isReady = false;
    });
    this.deps.onChange();
  }

  getStartBlockReason(): string | null {
    if (this.state.phase !== 'lobby') return 'A game is already running.';
    const players: PlayerState[] = [];
    this.state.players.forEach((p) => players.push(p));
    const connected = players.filter((p) => p.connected);
    if (connected.length < MIN_PLAYERS) return 'Not enough players.';
    if (connected.some((p) => !p.characterId)) return 'Everyone needs to pick a character.';
    if (connected.some((p) => !p.isReady)) return 'Everyone needs to be ready.';
    if (this.state.modeKind === 'single' && !isMinigameId(this.state.singleMinigameId)) {
      return 'Pick a game first.';
    }
    if (this.state.modeKind === 'tournament' && this.state.tournamentMinigameIds.length === 0) {
      return 'Pick at least one game for the tournament.';
    }
    return null;
  }

  startParty(sessionId: string): void {
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can start the game.');
    }
    const reason = this.getStartBlockReason();
    if (reason) return this.deps.sendError(sessionId, reason);

    this.totals = {};
    this.state.scores.clear();
    this.state.lastPlacements.clear();
    const customPlaylist = normalizeTournamentPlaylist([...this.state.tournamentMinigameIds]);
    this.playlist =
      this.state.modeKind === 'single'
        ? [this.state.singleMinigameId as MinigameId]
        : customPlaylist.length > 0
          ? customPlaylist
          : getTournamentPlaylist();
    this.state.roundCount = this.playlist.length;
    this.state.roundIndex = 0;
    this.beginRound(this.playlist[0]);
  }

  /** Leader-only: immediately replay the same single minigame from round results. */
  tryAgain(sessionId: string): void {
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can restart the game.');
    }
    if (this.state.phase !== 'round_results' || this.state.modeKind !== 'single') return;
    if (!isMinigameId(this.state.singleMinigameId)) return;
    this.beginRound(this.state.singleMinigameId);
  }

  /** Leader-only: toggle single-game auto-loop and configure countdown (>= 5s). */
  setAutoRetry(sessionId: string, payload: SetAutoRetryPayload | undefined): void {
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can change auto-loop settings.');
    }
    if (this.state.phase !== 'lobby' && this.state.phase !== 'round_results') return;
    const enabled = Boolean(payload?.enabled);
    const rawDelay =
      typeof payload?.delaySeconds === 'number' && Number.isFinite(payload.delaySeconds)
        ? Math.round(payload.delaySeconds)
        : this.state.autoRetryDelaySeconds;
    const clampedDelay = Math.max(
      TIMINGS.minAutoRetrySeconds,
      Math.min(TIMINGS.maxAutoRetrySeconds, rawDelay)
    );
    this.state.autoRetryEnabled = enabled;
    this.state.autoRetryDelaySeconds = clampedDelay;

    if (this.state.phase === 'round_results' && this.state.modeKind === 'single') {
      this.state.phaseTimer = enabled ? clampedDelay : 0;
    }
    this.deps.onChange();
  }

  kickPlayer(sessionId: string, targetId: unknown): void {
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can remove players.');
    }
    if (typeof targetId !== 'string' || targetId === sessionId || !this.state.players.has(targetId)) return;
    this.deps.kick(targetId, 'You were removed from the party by the leader.');
    this.removePlayer(targetId);
  }

  transferLeader(sessionId: string, targetId: unknown): void {
    if (this.state.phase !== 'lobby') {
      return this.deps.sendError(sessionId, 'Leadership can only be transferred in the lobby.');
    }
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can transfer leadership.');
    }
    if (typeof targetId !== 'string' || targetId === sessionId) return;
    const current = this.state.players.get(sessionId);
    const target = this.state.players.get(targetId);
    if (!current || !target) return;
    if (!target.connected) {
      return this.deps.sendError(sessionId, 'Cannot make a reconnecting player the party leader.');
    }
    current.isLeader = false;
    target.isLeader = true;
    this.deps.onChange();
  }

  disbandParty(sessionId: string): void {
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can disband the party.');
    }
    this.deps.disband();
  }

  // ---------------------------------------------------------------- round flow

  private participantIds(): string[] {
    const ids: string[] = [];
    this.state.players.forEach((p) => ids.push(p.sessionId));
    return ids;
  }

  private context(): MinigameContext {
    return {
      state: this.state,
      sim: this.sim,
      emit: (event) => this.deps.emit(event),
      rng: this.rng,
      elapsed: this.state.roundElapsed,
      participantIds: () => this.participantIds(),
      getSetting: (key) =>
        isMinigameId(this.state.currentMinigameId)
          ? resolveGameSetting(this.readGameSettings(), this.state.currentMinigameId, key)
          : '',
    };
  }

  private setPhase(phase: PartyPhase, timer = 0): void {
    this.state.phase = phase;
    this.state.phaseTimer = timer;
    this.lastCountdownValue = -1;
    this.deps.onChange();
  }

  private beginRound(minigameId: MinigameId): void {
    this.minigame?.teardown(this.context());
    this.roundSeedCounter += 1;
    const seed = (this.seedBase + this.roundSeedCounter * 7919) >>> 0;
    this.state.roundSeed = seed % 1_000_000;
    this.rng = createRng(seed);
    this.state.currentMinigameId = minigameId;
    this.state.roundElapsed = 0;
    this.state.players.forEach((p) => {
      p.assetsLoaded = false;
      p.active = false;
      p.progress = 0;
      p.anim = 'idle';
    });
    this.minigame = createMinigame(minigameId);
    this.minigame.setup(this.context());
    this.setPhase('loading', TIMINGS.loadingTimeoutSeconds);
  }

  assetsLoaded(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (player && this.state.phase === 'loading') player.assetsLoaded = true;
  }

  private allAssetsLoaded(): boolean {
    let all = true;
    this.state.players.forEach((p) => {
      if (p.connected && !p.assetsLoaded) all = false;
    });
    return all;
  }

  handleInput(sessionId: string, payload: PlayerInputPayload): void {
    if (this.state.phase !== 'playing' || this.state.pause.paused) return;
    if (!payload || typeof payload !== 'object') return;
    this.sim.setInput(sessionId, payload);
  }

  private endRound(): void {
    const minigame = this.minigame;
    if (!minigame) return;
    const ctx = this.context();
    const groups = minigame
      .getPlacements(ctx)
      .map((group) => group.filter((id) => this.state.players.has(id)))
      .filter((group) => group.length > 0);
    const entries = placementsToEntries(groups);

    this.state.lastPlacements.clear();
    for (const entry of entries) {
      this.state.lastPlacements.push(`${entry.sessionId}:${entry.placement}:${entry.points}`);
    }
    if (this.state.modeKind === 'tournament') {
      this.totals = mergeScores(this.totals, entries);
      this.state.scores.clear();
      for (const [sessionId, score] of Object.entries(this.totals)) {
        if (this.state.players.has(sessionId)) this.state.scores.set(sessionId, score);
      }
    }
    this.deps.emit({ type: 'round_end', minigameId: minigame.id });
    if (this.state.modeKind === 'single') {
      const delay = Math.max(TIMINGS.minAutoRetrySeconds, this.state.autoRetryDelaySeconds);
      this.setPhase('round_results', this.state.autoRetryEnabled ? delay : 0);
    } else {
      this.setPhase('round_results', TIMINGS.roundResultsSeconds);
    }
  }

  private advanceAfterResults(): void {
    const nextIndex = this.state.roundIndex + 1;
    if (this.state.modeKind === 'tournament' && nextIndex < this.playlist.length) {
      this.state.roundIndex = nextIndex;
      this.beginRound(this.playlist[nextIndex]);
    } else if (this.state.modeKind === 'tournament') {
      this.minigame?.teardown(this.context());
      this.minigame = null;
      this.setPhase('tournament_results', TIMINGS.tournamentResultsSeconds);
    } else if (this.state.autoRetryEnabled && isMinigameId(this.state.singleMinigameId)) {
      this.beginRound(this.state.singleMinigameId);
    } else {
      this.resetToLobby();
    }
  }

  /** Leader-only: abort whatever is happening and send everyone back to the lobby. */
  endGame(sessionId: string): void {
    if (!this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the party leader can end the game.');
    }
    if (this.state.phase === 'lobby') return;
    this.resetToLobby();
  }

  returnToLobby(sessionId: string): void {
    if (!this.isLeader(sessionId)) return;
    if (this.state.phase === 'tournament_results' || this.state.phase === 'round_results') {
      this.resetToLobby();
    }
  }

  private resetToLobby(): void {
    this.minigame?.teardown(this.context());
    this.minigame = null;
    this.endPauseImmediately();
    this.state.entities.clear();
    this.state.lastPlacements.clear();
    this.state.currentMinigameId = '';
    this.state.roundIndex = 0;
    this.state.roundCount = 0;
    this.state.roundElapsed = 0;
    this.totals = {};
    this.state.scores.clear();
    this.sim.reset([]);
    this.state.players.forEach((p) => {
      p.isReady = false;
      p.assetsLoaded = false;
      p.active = false;
      p.progress = 0;
      p.anim = 'idle';
      p.x = 0;
      p.y = 0;
      p.z = 0;
      p.vx = 0;
      p.vz = 0;
    });
    this.setPhase('lobby');
  }

  // ---------------------------------------------------------------- pause

  pause(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    const phase = this.state.phase;
    if (phase !== 'countdown' && phase !== 'playing') {
      return this.deps.sendError(sessionId, 'You can only pause during a game.');
    }
    if (this.state.pause.paused) return this.deps.sendError(sessionId, 'The game is already paused.');
    const cooldownUntil = this.pauseCooldownUntil.get(sessionId) ?? 0;
    if (this.clock < cooldownUntil) {
      const seconds = Math.ceil(cooldownUntil - this.clock);
      return this.deps.sendError(sessionId, `You can pause again in ${seconds}s.`);
    }
    const pause = this.state.pause;
    pause.paused = true;
    pause.pausedBySessionId = sessionId;
    pause.pausedByName = player.name;
    pause.secondsRemaining = TIMINGS.pauseMaxSeconds;
    pause.resumeCountdown = 0;
    this.sim.clearInput(sessionId);
    this.state.players.forEach((p) => this.sim.clearInput(p.sessionId));
    this.deps.onChange();
  }

  resume(sessionId: string): void {
    const pause = this.state.pause;
    if (!pause.paused || pause.resumeCountdown > 0) return;
    if (sessionId !== pause.pausedBySessionId && !this.isLeader(sessionId)) {
      return this.deps.sendError(sessionId, 'Only the player who paused or the leader can resume.');
    }
    this.beginResumeCountdown();
  }

  private beginResumeCountdown(): void {
    const pause = this.state.pause;
    if (!pause.paused) return;
    pause.resumeCountdown = TIMINGS.resumeCountdownSeconds;
  }

  private finishPause(): void {
    const pause = this.state.pause;
    if (pause.pausedBySessionId) {
      this.pauseCooldownUntil.set(pause.pausedBySessionId, this.clock + TIMINGS.pauseCooldownSeconds);
    }
    this.endPauseImmediately();
    this.deps.onChange();
  }

  private endPauseImmediately(): void {
    const pause = this.state.pause;
    pause.paused = false;
    pause.pausedBySessionId = '';
    pause.pausedByName = '';
    pause.secondsRemaining = 0;
    pause.resumeCountdown = 0;
  }

  private tickPause(dt: number): void {
    const pause = this.state.pause;
    if (pause.resumeCountdown > 0) {
      pause.resumeCountdown -= dt;
      if (pause.resumeCountdown <= 0) this.finishPause();
      return;
    }
    pause.secondsRemaining -= dt;
    if (pause.secondsRemaining <= 0) this.beginResumeCountdown();
  }

  // ---------------------------------------------------------------- tick

  tick(rawDt: number = SIM_DT): void {
    const dt = Math.min(Math.max(rawDt, 0), MAX_DT);
    this.clock += dt;
    this.refreshConnectionHealth();
    if (this.state.pause.paused) {
      this.tickPause(dt);
      return;
    }
    switch (this.state.phase) {
      case 'loading':
        this.tickLoading(dt);
        break;
      case 'countdown':
        this.tickCountdown(dt);
        break;
      case 'playing':
        this.tickPlaying(dt);
        break;
      case 'round_results':
        if (this.state.modeKind === 'tournament' || this.state.autoRetryEnabled) {
          this.tickTimer(dt, () => this.advanceAfterResults());
        }
        break;
      case 'tournament_results':
        this.tickTimer(dt, () => this.resetToLobby());
        break;
      default:
        break;
    }
  }

  private tickTimer(dt: number, onDone: () => void): void {
    this.state.phaseTimer -= dt;
    if (this.state.phaseTimer <= 0) onDone();
  }

  private tickLoading(dt: number): void {
    this.state.phaseTimer -= dt;
    if (this.allAssetsLoaded() || this.state.phaseTimer <= 0) {
      this.state.players.forEach((p) => {
        p.active = true;
      });
      this.setPhase('countdown', TIMINGS.countdownSeconds);
    }
  }

  private tickCountdown(dt: number): void {
    this.state.phaseTimer -= dt;
    const value = Math.ceil(this.state.phaseTimer);
    if (value !== this.lastCountdownValue && value > 0) {
      this.lastCountdownValue = value;
      this.deps.emit({ type: 'countdown', value });
    }
    if (this.state.phaseTimer <= 0) {
      this.deps.emit({ type: 'go' });
      this.setPhase('playing');
    }
  }

  private tickPlaying(dt: number): void {
    this.state.roundElapsed += dt;
    this.sim.stepAll(dt);
    const ctx = this.context();
    this.minigame?.step(ctx, dt);
    this.sim.syncState(
      [...this.sim.bodies.keys()].filter((id) => this.state.players.get(id)?.active && !this.sim.isFrozen(id))
    );
    if (this.minigame?.isFinished(this.context())) this.endRound();
  }
}
