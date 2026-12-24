import { BurstEffect } from './BurstEffect';
import { makePalette, type BurstConfig, type ParticleSystemOptions } from './ParticleSystem';
import type { EffectProps } from './effectTypes';

const BOOST_PHYSICS: ParticleSystemOptions = { gravity: -0.5, drag: 1.4 };

const BOOST_BURST: BurstConfig = {
  count: 26,
  speed: [1.2, 4.2],
  up: [0.3, 2.2],
  life: [0.45, 0.9],
  size: [0.2, 0.42],
  palette: makePalette(['#d7263d', '#ffffff', '#ffc933', '#ff7a8a']),
  radius: 0.6,
  grow: 0.5,
};

/** Candy-colored pop when a turbo, pad or drift boost fires. */
export function BoostBurst(props: EffectProps) {
  return (
    <BurstEffect {...props} effectKey="boost_burst" capacity={140} physics={BOOST_PHYSICS} burst={BOOST_BURST} yOffset={0.8} />
  );
}

const SHIELD_PHYSICS: ParticleSystemOptions = { gravity: -4, drag: 0.8 };

const SHIELD_BURST: BurstConfig = {
  count: 30,
  speed: [1.5, 4.5],
  up: [1, 3.5],
  life: [0.5, 1.0],
  size: [0.16, 0.34],
  palette: makePalette(['#9ad7f5', '#ffffff', '#d6f0ff']),
  radius: 0.9,
  grow: 0.4,
};

/** Ice shards when the Frosty Shield blocks a hit. */
export function ShieldShatter(props: EffectProps) {
  return (
    <BurstEffect {...props} effectKey="shield_shatter" capacity={120} physics={SHIELD_PHYSICS} burst={SHIELD_BURST} yOffset={1.0} />
  );
}
