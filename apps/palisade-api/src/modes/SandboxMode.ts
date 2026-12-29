import { getGameModeCapabilities } from '@average.dev/palisade-shared';
import type { GameModeContext, GameModeHandler } from './GameModeHandler';

/**
 * Free-build / combat skirmish mode handler without wave pressure.
 */
export class SandboxMode implements GameModeHandler {
  readonly modeId = 'sandbox' as const;
  readonly capabilities = getGameModeCapabilities(this.modeId);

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
    // Sandbox mode performs no wave simulation.
  }

  getPlayerSpawnMinRadius(): number {
    return 0;
  }
}
