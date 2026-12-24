import { useGameRuntime } from '../../core/runtime';
import { RaceParticles } from './effects/RaceParticles';
import { SpeedLines } from './effects/SpeedLines';
import { BoostPads, ItemBoxes, Projectiles } from './SceneObjects';
import { TrackDecor } from './TrackDecor';
import { TrackSurface } from './TrackSurface';

/** Sleigh Race scene: the looping track, scenery, presents, pads, projectiles and race effects. */
export function SleighRaceScene() {
  const runtime = useGameRuntime();
  const rich = runtime.quality.tier === 'high';
  return (
    <>
      <TrackSurface />
      <TrackDecor />
      <BoostPads />
      <ItemBoxes />
      <Projectiles />
      <RaceParticles />
      {rich ? <SpeedLines /> : null}
    </>
  );
}
