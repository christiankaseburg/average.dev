import type { MinigameId } from '@average.dev/christmas-party-shared';
import type { ClientMinigameModule } from './ClientMinigameModule';
import { candyCaneDashModule } from './candy-cane-dash';
import { downhillSleighModule } from './downhill-sleigh';
import { feastSquareModule } from './feast-square';
import { frostyTilesModule } from './frosty-tiles';
import { sleighRaceModule } from './sleigh-race';

/**
 * Client minigame registry. To add a game: implement a `ClientMinigameModule` under
 * `minigames/<id>/` and add one line here (the shared lib + API need their own entries).
 */
export const CLIENT_MINIGAMES: Readonly<Record<MinigameId, ClientMinigameModule>> = {
  frosty_tiles: frostyTilesModule,
  candy_cane_dash: candyCaneDashModule,
  sleigh_race: sleighRaceModule,
  downhill_sleigh: downhillSleighModule,
  feast_square: feastSquareModule,
};

export function getClientMinigame(id: string): ClientMinigameModule | null {
  return (CLIENT_MINIGAMES as Record<string, ClientMinigameModule | undefined>)[id] ?? null;
}
