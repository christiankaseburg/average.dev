import {
  PLAYER_BOX_CONFIG,
  getGameModeCapabilities,
  type DuelWinReason,
  type Vec3,
} from '@average.dev/palisade-shared';
import { DuelPlayerStatsSchema, type PlayerSchema } from '../rooms/schema/GameState';
import type { GameModeContext, GameModeHandler } from './GameModeHandler';

export const DUEL_COUNTDOWN_SECONDS = 3;
export const DUEL_BOUT_DURATION_SECONDS = 90;
export const DUEL_BOUT_END_SECONDS = 3.5;
export const DUEL_SPAWN_OFFSET_X = 4.8;

const WIN_REASON_LABELS: Record<Exclude<DuelWinReason, ''>, string> = {
  ko: 'KO',
  ring_out: 'RING OUT',
  timeout: 'TIMEOUT',
  forfeit: 'FORFEIT',
};

/**
 * Authoritative King of the Hill 1v1 Duel mode handler.
 * - First two eligible players fight (party leader first, then next by joinOrder).
 * - Winner remains as King; loser rotates to the back of the queue.
 * - Every bout starts fresh with 100% HP and reset combat cooldowns.
 * - If everyone else leaves, the sole player enters free-roam until a challenger joins.
 */
export class DuelMode implements GameModeHandler {
  readonly modeId = 'duel' as const;
  readonly capabilities = getGameModeCapabilities(this.modeId);

  private phaseTimer = 0;
  private matchElapsed = 0;

  getPlayerSpawnMinRadius(): number {
    return 0;
  }

  getPlayerSpawnPosition(ctx: GameModeContext, joinOrder: number): Vec3 {
    const center = ctx.map.playerSpawnCenter;
    const offset = joinOrder % 2 === 0 ? -DUEL_SPAWN_OFFSET_X : DUEL_SPAWN_OFFSET_X;
    return {
      x: center.x + offset,
      y: PLAYER_BOX_CONFIG.yOffset,
      z: center.z,
    };
  }

  onRoomCreate(ctx: GameModeContext): void {
    ctx.syncMapResources();
    this.resetDuelState(ctx);
  }

  onMatchStart(ctx: GameModeContext): void {
    ctx.syncMapResources();
    this.resetDuelState(ctx);
  }

  onMatchReset(ctx: GameModeContext): void {
    ctx.syncMapResources();
    this.resetDuelState(ctx);
  }

  onMatchEnd(ctx: GameModeContext): void {
    this.resetDuelState(ctx);
  }

  onArenaReady(ctx: GameModeContext): void {
    this.resetDuelState(ctx);
    const eligible = this.getEligiblePlayersSorted(ctx);
    for (const player of eligible) {
      this.ensureStats(ctx, player);
    }

    if (eligible.length === 0) {
      return;
    }

    const [first, ...rest] = eligible;
    ctx.state.duel.kingSessionId = first.sessionId;
    this.setQueueIds(
      ctx,
      rest.map((p) => p.sessionId)
    );

    if (rest.length === 0) {
      this.enterSoloFreeRoam(ctx, first.sessionId);
      return;
    }

    this.startNextBout(ctx);
  }

  onPlayerReadyInMatch(ctx: GameModeContext, player: PlayerSchema): void {
    if (ctx.state.phase !== 'playing') {
      return;
    }
    this.ensureStats(ctx, player);

    const duel = ctx.state.duel;
    const id = player.sessionId;
    if (
      duel.kingSessionId === id ||
      duel.challengerSessionId === id ||
      this.getQueueIds(ctx).includes(id)
    ) {
      return;
    }

    if (duel.duelPhase === 'idle' || !ctx.state.players.has(duel.kingSessionId)) {
      duel.kingSessionId = id;
      this.enterSoloFreeRoam(ctx, id);
      return;
    }

    if (duel.duelPhase === 'waiting_for_challenger') {
      this.setQueueIds(ctx, [id]);
      ctx.broadcastSystemMessage(`${player.name} stepped into the arena! Preparing duel.`);
      this.startNextBout(ctx);
      return;
    }

    const nextQueue = [...this.getQueueIds(ctx), id];
    this.setQueueIds(ctx, nextQueue);
    ctx.setPlayerSpectating?.(id, true);
    ctx.broadcastSystemMessage(`${player.name} joined the duel queue.`);
  }

  onPlayerLeave(ctx: GameModeContext, sessionId: string): void {
    const duel = ctx.state.duel;
    const filteredQueue = this.getQueueIds(ctx).filter((id) => id !== sessionId);
    this.setQueueIds(ctx, filteredQueue);

    if (ctx.state.phase !== 'playing') {
      return;
    }

    if (duel.duelPhase === 'countdown' || duel.duelPhase === 'fighting') {
      if (sessionId === duel.kingSessionId && duel.challengerSessionId) {
        this.concludeBout(ctx, duel.challengerSessionId, sessionId, 'forfeit');
        return;
      }
      if (sessionId === duel.challengerSessionId && duel.kingSessionId) {
        this.concludeBout(ctx, duel.kingSessionId, sessionId, 'forfeit');
        return;
      }
    }

    if (duel.duelPhase === 'waiting_for_challenger' && sessionId === duel.kingSessionId) {
      const next = this.popNextValidQueuePlayer(ctx);
      if (next) {
        duel.kingSessionId = next;
        this.enterSoloFreeRoam(ctx, next);
      } else {
        this.resetDuelState(ctx);
      }
      return;
    }

    if (duel.duelPhase === 'bout_end' && sessionId === duel.kingSessionId) {
      duel.kingSessionId = this.popNextValidQueuePlayer(ctx) ?? '';
    }
  }

  onPlayerEliminated(
    ctx: GameModeContext,
    victimSessionId: string,
    _attackerId: string
  ): void {
    const duel = ctx.state.duel;

    if (
      duel.duelPhase === 'waiting_for_challenger' &&
      victimSessionId === duel.kingSessionId
    ) {
      const victim = ctx.state.players.get(victimSessionId);
      const center = ctx.map.playerSpawnCenter;
      ctx.resetFighterForBout?.(
        victimSessionId,
        { x: center.x, y: PLAYER_BOX_CONFIG.yOffset, z: center.z },
        0
      );
      ctx.setPlayerSpectating?.(victimSessionId, false);
      if (victim) {
        ctx.broadcastSystemMessage(`${victim.name} fell off the arena — back to center!`);
      }
      return;
    }

    if (duel.duelPhase !== 'fighting') {
      return;
    }

    let winnerId = '';
    if (victimSessionId === duel.kingSessionId) {
      winnerId = duel.challengerSessionId;
    } else if (victimSessionId === duel.challengerSessionId) {
      winnerId = duel.kingSessionId;
    } else {
      return;
    }

    const victim = ctx.state.players.get(victimSessionId);
    const killY = ctx.map.voidFall?.killY;
    const isRingOut =
      typeof killY === 'number' && victim !== undefined && victim.y <= killY + 0.5;
    this.concludeBout(ctx, winnerId, victimSessionId, isRingOut ? 'ring_out' : 'ko');
  }

  canPlayerMove(ctx: GameModeContext, _sessionId: string): boolean {
    return ctx.state.duel.duelPhase !== 'countdown';
  }

  canPlayerAttack(ctx: GameModeContext, sessionId: string): boolean {
    const duel = ctx.state.duel;
    if (duel.duelPhase === 'fighting') {
      return sessionId === duel.kingSessionId || sessionId === duel.challengerSessionId;
    }
    if (duel.duelPhase === 'waiting_for_challenger') {
      return sessionId === duel.kingSessionId;
    }
    return false;
  }

  step(ctx: GameModeContext, dtSeconds: number, _nowMs: number): void {
    if (ctx.state.phase !== 'playing') {
      return;
    }
    const duel = ctx.state.duel;
    this.matchElapsed += dtSeconds;
    const elapsedSeconds = Math.floor(this.matchElapsed);
    if (duel.matchElapsedSeconds !== elapsedSeconds) {
      duel.matchElapsedSeconds = elapsedSeconds;
    }

    if (duel.duelPhase === 'countdown') {
      this.setPhaseTimer(ctx, Math.max(0, this.phaseTimer - dtSeconds));
      if (this.phaseTimer <= 0) {
        duel.duelPhase = 'fighting';
        this.setPhaseTimer(ctx, DUEL_BOUT_DURATION_SECONDS);
        ctx.broadcastSystemMessage(`Bout #${duel.boutNumber}: FIGHT!`);
      }
      return;
    }

    if (duel.duelPhase === 'fighting') {
      this.setPhaseTimer(ctx, Math.max(0, this.phaseTimer - dtSeconds));
      if (this.phaseTimer <= 0) {
        this.resolveTimeout(ctx);
      }
      return;
    }

    if (duel.duelPhase === 'bout_end') {
      this.setPhaseTimer(ctx, Math.max(0, this.phaseTimer - dtSeconds));
      if (this.phaseTimer <= 0) {
        this.advanceAfterBoutEnd(ctx);
      }
    }
  }

  private resolveTimeout(ctx: GameModeContext): void {
    const duel = ctx.state.duel;
    const king = ctx.state.players.get(duel.kingSessionId);
    const challenger = ctx.state.players.get(duel.challengerSessionId);
    if (!king && !challenger) {
      this.advanceAfterBoutEnd(ctx);
      return;
    }
    if (!king) {
      this.concludeBout(ctx, duel.challengerSessionId, duel.kingSessionId, 'timeout');
      return;
    }
    if (!challenger) {
      this.concludeBout(ctx, duel.kingSessionId, duel.challengerSessionId, 'timeout');
      return;
    }
    const kingRatio = king.maxHp > 0 ? king.hp / king.maxHp : 0;
    const challengerRatio = challenger.maxHp > 0 ? challenger.hp / challenger.maxHp : 0;
    if (kingRatio >= challengerRatio) {
      this.concludeBout(ctx, king.sessionId, challenger.sessionId, 'timeout');
    } else {
      this.concludeBout(ctx, challenger.sessionId, king.sessionId, 'timeout');
    }
  }

  private advanceAfterBoutEnd(ctx: GameModeContext): void {
    const duel = ctx.state.duel;
    const validQueue = this.getQueueIds(ctx).filter((id) => ctx.state.players.has(id));
    this.setQueueIds(ctx, validQueue);

    if (!duel.kingSessionId || !ctx.state.players.has(duel.kingSessionId)) {
      duel.kingSessionId = this.popNextValidQueuePlayer(ctx) ?? '';
    }

    if (!duel.kingSessionId) {
      this.resetDuelState(ctx);
      return;
    }

    if (this.getQueueIds(ctx).length > 0) {
      this.startNextBout(ctx);
      return;
    }

    this.enterSoloFreeRoam(ctx, duel.kingSessionId);
  }

  private startNextBout(ctx: GameModeContext): void {
    const duel = ctx.state.duel;
    const challengerId = this.popNextValidQueuePlayer(ctx);
    if (!challengerId || !ctx.state.players.has(duel.kingSessionId)) {
      if (duel.kingSessionId && ctx.state.players.has(duel.kingSessionId)) {
        this.enterSoloFreeRoam(ctx, duel.kingSessionId);
      } else {
        this.resetDuelState(ctx);
      }
      return;
    }

    const kingId = duel.kingSessionId;
    const center = ctx.map.playerSpawnCenter;
    duel.challengerSessionId = challengerId;
    duel.boutNumber += 1;
    duel.duelPhase = 'countdown';
    duel.lastWinnerSessionId = '';
    duel.lastWinReason = '';
    this.setPhaseTimer(ctx, DUEL_COUNTDOWN_SECONDS);

    ctx.clearCombatTransientState?.();
    ctx.resetFighterForBout?.(
      kingId,
      {
        x: center.x - DUEL_SPAWN_OFFSET_X,
        y: PLAYER_BOX_CONFIG.yOffset,
        z: center.z,
      },
      Math.PI / 2
    );
    ctx.resetFighterForBout?.(
      challengerId,
      {
        x: center.x + DUEL_SPAWN_OFFSET_X,
        y: PLAYER_BOX_CONFIG.yOffset,
        z: center.z,
      },
      -Math.PI / 2
    );

    ctx.state.players.forEach((_p, id) => {
      const isFighter = id === kingId || id === challengerId;
      ctx.setPlayerSpectating?.(id, !isFighter);
    });

    const kingName = ctx.state.players.get(kingId)?.name ?? 'King';
    const challengerName = ctx.state.players.get(challengerId)?.name ?? 'Challenger';
    ctx.broadcastSystemMessage(
      `Bout #${duel.boutNumber}: ${kingName} vs ${challengerName}!`
    );
  }

  private concludeBout(
    ctx: GameModeContext,
    winnerId: string,
    loserId: string,
    reason: Exclude<DuelWinReason, ''>
  ): void {
    const duel = ctx.state.duel;
    if (duel.duelPhase === 'bout_end') {
      return;
    }

    duel.duelPhase = 'bout_end';
    duel.lastWinnerSessionId = winnerId;
    duel.lastWinReason = reason;
    this.setPhaseTimer(ctx, DUEL_BOUT_END_SECONDS);

    const winnerPlayer = ctx.state.players.get(winnerId);
    const loserPlayer = ctx.state.players.get(loserId);

    if (winnerId) {
      const winnerStats = this.getOrCreateStatsById(
        ctx,
        winnerId,
        winnerPlayer?.name ?? 'Champion'
      );
      winnerStats.wins += 1;
      winnerStats.streak += 1;
      if (winnerStats.streak > winnerStats.bestStreak) {
        winnerStats.bestStreak = winnerStats.streak;
      }
      if (reason === 'ring_out') {
        winnerStats.ringOuts += 1;
      }
    }

    if (loserId) {
      const loserStats = ctx.state.duel.stats.get(loserId);
      if (loserStats) {
        loserStats.losses += 1;
        loserStats.streak = 0;
      }
    }

    const nextQueue = this.getQueueIds(ctx).filter(
      (id) => id !== winnerId && id !== loserId && ctx.state.players.has(id)
    );
    if (loserId && ctx.state.players.has(loserId)) {
      nextQueue.push(loserId);
    }
    this.setQueueIds(ctx, nextQueue);

    duel.kingSessionId = winnerId;
    duel.challengerSessionId = '';

    const winnerName =
      winnerPlayer?.name ?? ctx.state.duel.stats.get(winnerId)?.name ?? 'Champion';
    const label = WIN_REASON_LABELS[reason];
    ctx.broadcastSystemMessage(`${label}! ${winnerName} holds the crown!`);
  }

  private enterSoloFreeRoam(ctx: GameModeContext, kingId: string): void {
    const duel = ctx.state.duel;
    duel.duelPhase = 'waiting_for_challenger';
    duel.kingSessionId = kingId;
    duel.challengerSessionId = '';
    this.setQueueIds(ctx, []);
    this.setPhaseTimer(ctx, 0);

    const center = ctx.map.playerSpawnCenter;
    ctx.clearCombatTransientState?.();
    ctx.resetFighterForBout?.(
      kingId,
      { x: center.x, y: PLAYER_BOX_CONFIG.yOffset, z: center.z },
      0
    );
    ctx.setPlayerSpectating?.(kingId, false);

    const kingName = ctx.state.players.get(kingId)?.name ?? 'Fighter';
    ctx.broadcastSystemMessage(
      `${kingName} awaits a challenger. Free-roam active until someone joins!`
    );
  }

  private getEligiblePlayersSorted(ctx: GameModeContext): PlayerSchema[] {
    const list: PlayerSchema[] = [];
    ctx.state.players.forEach((player) => {
      if (player.hasChosenBuild) {
        list.push(player);
      }
    });
    const hostId = ctx.state.hostSessionId;
    list.sort((a, b) => {
      if (a.sessionId === hostId && b.sessionId !== hostId) return -1;
      if (b.sessionId === hostId && a.sessionId !== hostId) return 1;
      return a.joinOrder - b.joinOrder;
    });
    return list;
  }

  private ensureStats(ctx: GameModeContext, player: PlayerSchema): DuelPlayerStatsSchema {
    return this.getOrCreateStatsById(ctx, player.sessionId, player.name);
  }

  private getOrCreateStatsById(
    ctx: GameModeContext,
    sessionId: string,
    name: string
  ): DuelPlayerStatsSchema {
    let entry = ctx.state.duel.stats.get(sessionId);
    if (!entry) {
      entry = new DuelPlayerStatsSchema();
      entry.sessionId = sessionId;
      entry.name = name;
      ctx.state.duel.stats.set(sessionId, entry);
    } else if (name && entry.name !== name) {
      entry.name = name;
    }
    return entry;
  }

  private getQueueIds(ctx: GameModeContext): string[] {
    const out: string[] = [];
    ctx.state.duel.queueOrder.forEach((id) => {
      out.push(id);
    });
    return out;
  }

  private setQueueIds(ctx: GameModeContext, ids: readonly string[]): void {
    const arr = ctx.state.duel.queueOrder;
    arr.clear();
    for (const id of ids) {
      arr.push(id);
    }
  }

  private popNextValidQueuePlayer(ctx: GameModeContext): string | undefined {
    const queue = this.getQueueIds(ctx);
    while (queue.length > 0) {
      const candidate = queue.shift() as string;
      if (ctx.state.players.has(candidate)) {
        this.setQueueIds(ctx, queue);
        return candidate;
      }
    }
    this.setQueueIds(ctx, []);
    return undefined;
  }

  private setPhaseTimer(ctx: GameModeContext, nextSeconds: number): void {
    this.phaseTimer = nextSeconds;
    const rounded = Math.max(0, Math.ceil(nextSeconds));
    if (ctx.state.duel.phaseTimerSeconds !== rounded) {
      ctx.state.duel.phaseTimerSeconds = rounded;
    }
  }

  private resetDuelState(ctx: GameModeContext): void {
    const duel = ctx.state.duel;
    this.phaseTimer = 0;
    this.matchElapsed = 0;
    duel.duelPhase = 'idle';
    duel.kingSessionId = '';
    duel.challengerSessionId = '';
    duel.queueOrder.clear();
    duel.boutNumber = 0;
    duel.phaseTimerSeconds = 0;
    duel.matchElapsedSeconds = 0;
    duel.lastWinnerSessionId = '';
    duel.lastWinReason = '';
    duel.stats.clear();
  }
}
