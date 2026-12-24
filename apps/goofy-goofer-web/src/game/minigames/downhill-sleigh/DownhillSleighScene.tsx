import { useGameRuntime } from '../../core/runtime';
import { SpeedLines } from '../sleigh-race/effects/SpeedLines';
import {
  DownhillBoostPads,
  DownhillDecor,
  DownhillDynamicEntities,
  DownhillItemBoxes,
  DownhillObstacles,
  DownhillParticles,
  DownhillRamps,
} from './DownhillObjects';
import { DownhillTrackSurface } from './DownhillTrackSurface';

/** Downhill Sleigh scene: 3D alpine slope, ski-jump ramps, obstacles, items, decor, and spray. */
export function DownhillSleighScene() {
  const runtime = useGameRuntime();
  const rich = runtime.quality.tier === 'high';
  return (
    <>
      <DownhillTrackSurface />
      <DownhillRamps />
      <DownhillObstacles />
      <DownhillBoostPads />
      <DownhillItemBoxes />
      <DownhillDynamicEntities />
      <DownhillDecor />
      <DownhillParticles />
      {rich ? <SpeedLines /> : null}
    </>
  );
}
