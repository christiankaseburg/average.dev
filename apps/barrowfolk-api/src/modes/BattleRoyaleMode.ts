import {
  GAME_CONSTANTS,
  type GameType,
} from '@average.dev/barrowfolk-shared';
import type { PlayerState } from '../rooms/schema/BattleRoyaleState';
import type { GameModeContext, GameModeHandler } from './GameModeHandler';

export class BattleRoyaleMode implements GameModeHandler {
  readonly gameType: GameType = 'battle_royale';
  readonly supportsNpcs = false;

  onRoomCreate(ctx: GameModeContext): void {
    ctx.state.waveNumber = 0;
    ctx.state.wavePhase = 'prep';
    ctx.state.waveTimerSeconds = 0;
    ctx.state.zombiesRemaining = 0;
    ctx.state.resourceNodes.clear();
    ctx.clearNpcs();
    ctx.spawnArenaItems();
  }

  onMatchStart(ctx: GameModeContext): void {
    ctx.state.waveNumber = 0;
    ctx.state.wavePhase = 'prep';
    ctx.state.waveTimerSeconds = 0;
    ctx.state.zombiesRemaining = 0;
    ctx.state.resourceNodes.clear();
    ctx.clearNpcs();
    ctx.spawnArenaItems();
  }

  onMatchReset(ctx: GameModeContext): void {
    ctx.state.waveNumber = 0;
    ctx.state.wavePhase = 'prep';
    ctx.state.waveTimerSeconds = 0;
    ctx.state.zombiesRemaining = 0;
    ctx.state.resourceNodes.clear();
    ctx.clearNpcs();
    ctx.spawnArenaItems();
  }

  step(): void {
    // Battle Royale has no wave timer or AI NPC ticks.
  }

  onPlayerMeleeMiss(): void {
    // No harvestable nodes in Battle Royale.
  }

  onHarvestResource(): void {
    // Not used in Battle Royale.
  }

  onWaveStartEarly(): void {
    // Not used in Battle Royale.
  }

  canAffordStructure(): boolean {
    return false;
  }

  deductStructureCost(): void {
    // Builder mode is disabled in Battle Royale.
  }

  refundStructureCost(): void {
    // Builder mode is disabled in Battle Royale.
  }

  checkMatchEnd(ctx: GameModeContext): void {
    if (ctx.state.phase !== 'playing') return;
    if (ctx.state.players.size < GAME_CONSTANTS.MIN_PLAYERS_TO_START) return;

    const alivePlayers: PlayerState[] = [];
    ctx.state.players.forEach((p) => {
      if (p.isAlive) alivePlayers.push(p);
    });

    if (alivePlayers.length > 1) return;

    const winner = alivePlayers[0];
    ctx.state.phase = 'ended';
    ctx.state.winnerSessionId = winner?.sessionId ?? '';

    if (winner) {
      ctx.pushSystemMessage(`${winner.name} wins the Battle Royale!`);
      ctx.recordMatch(winner.sessionId, winner.name);
    }

    ctx.syncMetadata();
  }
}
