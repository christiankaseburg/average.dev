import type { GameModeContext, GameModeHandler } from './GameModeHandler';

/**
 * Survivor mode handler.
 * Phase 1 initializes map resources cleanly; Phase 2 attaches prep countdowns,
 * queued monster wave spawning (capped by MAP_GAME_LIMITS.recommendedMaxActiveNpcs),
 * resource harvesting, and destructible base structures here.
 */
export class SurvivorMode implements GameModeHandler {
  readonly modeId = 'survivor' as const;

  onRoomCreate(ctx: GameModeContext): void {
    ctx.syncMapResources();
  }

  onMatchStart(ctx: GameModeContext): void {
    ctx.syncMapResources();
  }

  onMatchReset(ctx: GameModeContext): void {
    ctx.syncMapResources();
  }

  step(_ctx: GameModeContext, _dtSeconds: number, _nowMs: number): void {
    // Phase 2 wave spawning & AI loop hooks in here.
  }
}
