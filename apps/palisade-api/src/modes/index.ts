import type { GameModeId } from '@average.dev/palisade-shared';
import type { GameModeHandler } from './GameModeHandler';
import { SandboxMode } from './SandboxMode';
import { SurvivorMode } from './SurvivorMode';

export * from './GameModeHandler';
export * from './SandboxMode';
export * from './SurvivorMode';

// TODO(duel-mode): Register DuelMode factory here once duel gameplay rules are added.
const MODE_HANDLER_FACTORIES: Readonly<Record<GameModeId, () => GameModeHandler>> = {
  sandbox: () => new SandboxMode(),
  survivor: () => new SurvivorMode(),
};

export function createGameModeHandler(mode: GameModeId): GameModeHandler {
  return MODE_HANDLER_FACTORIES[mode]();
}
