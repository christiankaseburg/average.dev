import type { GameModeId } from '@average.dev/palisade-shared';
import { DuelMode } from './DuelMode';
import type { GameModeHandler } from './GameModeHandler';
import { SandboxMode } from './SandboxMode';
import { SurvivorMode } from './SurvivorMode';

export * from './DuelMode';
export * from './GameModeHandler';
export * from './SandboxMode';
export * from './SurvivorMode';

const MODE_HANDLER_FACTORIES: Readonly<Record<GameModeId, () => GameModeHandler>> = {
  sandbox: () => new SandboxMode(),
  survivor: () => new SurvivorMode(),
  duel: () => new DuelMode(),
};

export function createGameModeHandler(mode: GameModeId): GameModeHandler {
  return MODE_HANDLER_FACTORIES[mode]();
}
