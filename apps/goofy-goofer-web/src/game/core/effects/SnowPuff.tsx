import { BurstEffect } from './BurstEffect';
import { makePalette, type BurstConfig, type ParticleSystemOptions } from './ParticleSystem';
import type { EffectProps } from './effectTypes';

const PHYSICS: ParticleSystemOptions = { gravity: 3.5, drag: 2.2 };

const BURST: BurstConfig = {
  count: 10,
  speed: [0.8, 2.4],
  up: [0.8, 2.2],
  life: [0.35, 0.7],
  size: [0.22, 0.4],
  palette: makePalette(['#ffffff', '#e6f3ff', '#cfe6ff']),
  radius: 0.25,
  grow: 1.6,
};

/** Puff of snow on landings and push hits. */
export function SnowPuff(props: EffectProps) {
  return <BurstEffect {...props} effectKey="snow_puff" capacity={110} physics={PHYSICS} burst={BURST} yOffset={0.1} />;
}
