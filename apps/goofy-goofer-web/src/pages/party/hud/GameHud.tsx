import { Box } from '@chakra-ui/react';
import { isMinigameId, type MinigameId } from '@average.dev/goofy-goofer-shared';
import type { ComponentType } from 'react';
import { CandyCaneDashHud } from './CandyCaneDashHud';
import { DownhillSleighHud } from './DownhillSleighHud';
import { FeastSquareHud } from './FeastSquareHud';
import { FrostyTilesHud } from './FrostyTilesHud';
import { RoundInfoCard } from './RoundInfoCard';
import { SleighRaceHud } from './SleighRaceHud';
import type { HudProps } from './types';

/** Extension point: add a HUD here when a minigame is added to the shared registry. */
export const HUD_BY_MINIGAME: Readonly<Record<MinigameId, ComponentType<HudProps>>> = {
  frosty_tiles: FrostyTilesHud,
  candy_cane_dash: CandyCaneDashHud,
  sleigh_race: SleighRaceHud,
  downhill_sleigh: DownhillSleighHud,
  feast_square: FeastSquareHud,
};

/** Overlay HUD for the countdown/playing phases. Never intercepts pointer events. */
export function GameHud({ snapshot }: HudProps) {
  const Hud = isMinigameId(snapshot.currentMinigameId) ? HUD_BY_MINIGAME[snapshot.currentMinigameId] : null;
  const tournamentCard = snapshot.modeKind === 'tournament' ? <RoundInfoCard snapshot={snapshot} inline /> : null;
  return (
    <Box position="absolute" inset="0" pointerEvents="none" zIndex={5} pt="env(safe-area-inset-top)" data-testid="game-hud">
      {Hud ? <Hud snapshot={snapshot} tournamentCard={tournamentCard} /> : <RoundInfoCard snapshot={snapshot} />}
    </Box>
  );
}
