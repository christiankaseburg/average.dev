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

/** Downhill Sleigh scene: 3D alpine slope, ski-jump ramps, obstacles, items, decor, spray, and speed lines. */
export function DownhillSleighScene() {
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
      <SpeedLines />
    </>
  );
}
