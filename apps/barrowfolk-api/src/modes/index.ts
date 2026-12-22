import type { GameType } from '@average.dev/barrowfolk-shared';
import { BattleRoyaleMode } from './BattleRoyaleMode';
import type { GameModeHandler } from './GameModeHandler';
import { PlaygroundMode } from './PlaygroundMode';
import { ZombieDefenseMode } from './ZombieDefenseMode';

export type { GameModeContext, GameModeHandler } from './GameModeHandler';
export { BattleRoyaleMode } from './BattleRoyaleMode';
export { PlaygroundMode } from './PlaygroundMode';
export { ZombieDefenseMode } from './ZombieDefenseMode';

export function createGameModeHandler(gameType: GameType): GameModeHandler {
  switch (gameType) {
    case 'zombie_defense':
      return new ZombieDefenseMode();
    case 'playground':
      return new PlaygroundMode();
    case 'battle_royale':
    default:
      return new BattleRoyaleMode();
  }
}
