import type { GameModeId } from '@average.dev/palisade-shared';
import type { GameModeHandler } from './GameModeHandler';
import { SandboxMode } from './SandboxMode';
import { SurvivorMode } from './SurvivorMode';

export * from './GameModeHandler';
export * from './SandboxMode';
export * from './SurvivorMode';

export function createGameModeHandler(mode: GameModeId): GameModeHandler {
  return mode === 'sandbox' ? new SandboxMode() : new SurvivorMode();
}
