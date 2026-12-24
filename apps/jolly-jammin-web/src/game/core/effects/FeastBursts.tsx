import { BurstEffect } from './BurstEffect';
import { makePalette, type BurstConfig, type ParticleSystemOptions } from './ParticleSystem';
import type { EffectProps } from './effectTypes';

const CRUMB_PHYSICS: ParticleSystemOptions = { gravity: 9.5, drag: 1.8 };

const CRUMB_BURST: BurstConfig = {
  count: 16,
  speed: [1.4, 3.6],
  up: [2.2, 4.8],
  life: [0.35, 0.65],
  size: [0.16, 0.3],
  palette: makePalette(['#d7263d', '#ffc933', '#fff6e0', '#b8692a', '#2ecc71']),
  radius: 0.35,
  grow: -0.35,
};

/** Playful candy/cookie crumb pop when an edible treat gets eaten in Feast Square. */
export function FeastCrumbs(props: EffectProps) {
  return <BurstEffect {...props} effectKey="feast_crumbs" capacity={160} physics={CRUMB_PHYSICS} burst={CRUMB_BURST} yOffset={0.5} />;
}
