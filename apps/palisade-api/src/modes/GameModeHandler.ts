import type { GameModeId, MapDefinition } from '@average.dev/palisade-shared';
import type { PalisadeState } from '../rooms/schema/PalisadeState';

export interface GameModeContext {
  readonly state: PalisadeState;
  readonly map: MapDefinition;
  syncMapResources(): void;
  broadcastSystemMessage(text: string): void;
}

/**
 * Strategy interface isolating per-mode rules (Survivor waves/harvesting vs Sandbox)
 * from PalisadeRoom's core networking, movement, building, and combat lifecycle.
 */
export interface GameModeHandler {
  readonly modeId: GameModeId;
  onRoomCreate(ctx: GameModeContext): void;
  onMatchStart(ctx: GameModeContext): void;
  onMatchReset(ctx: GameModeContext): void;
  step(ctx: GameModeContext, dtSeconds: number, nowMs: number): void;
}
