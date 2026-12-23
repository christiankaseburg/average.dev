import type { MinigameId } from '@average.dev/christmas-party-shared';
import type { Minigame, MinigameFactory } from './Minigame';
import { CandyCaneDashMinigame } from './candy-cane-dash/CandyCaneDashMinigame';
import { DownhillSleighMinigame } from './downhill-sleigh/DownhillSleighMinigame';
import { FeastSquareMinigame } from './feast-square/FeastSquareMinigame';
import { SleighRaceMinigame } from './sleigh-race/SleighRaceMinigame';
import { FrostyTilesMinigame } from './frosty-tiles/FrostyTilesMinigame';

/** Add new minigames here (and to MINIGAME_IDS / MINIGAME_REGISTRY in the shared lib). */
const FACTORIES: Record<MinigameId, MinigameFactory> = {
  frosty_tiles: () => new FrostyTilesMinigame(),
  candy_cane_dash: () => new CandyCaneDashMinigame(),
  sleigh_race: () => new SleighRaceMinigame(),
  downhill_sleigh: () => new DownhillSleighMinigame(),
  feast_square: () => new FeastSquareMinigame(),
};

export function createMinigame(id: MinigameId): Minigame {
  return FACTORIES[id]();
}
