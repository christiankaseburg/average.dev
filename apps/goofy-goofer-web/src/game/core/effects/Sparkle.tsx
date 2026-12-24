import { BurstEffect } from './BurstEffect';
import { makePalette, type BurstConfig, type ParticleSystemOptions } from './ParticleSystem';
import type { EffectProps } from './effectTypes';

const PHYSICS: ParticleSystemOptions = { gravity: -1.2, drag: 1.2 };

const BURST: BurstConfig = {
  count: 22,
  speed: [0.3, 1.6],
  up: [0.6, 2.4],
  life: [0.6, 1.1],
  size: [0.16, 0.3],
  palette: makePalette(['#fff3a8', '#ffd23f', '#ffffff']),
  radius: 0.45,
  grow: 0.5,
};

/** Gold sparkles (checkpoints / finishing). */
export function Sparkle(props: EffectProps) {
  return <BurstEffect {...props} effectKey="sparkle" capacity={110} physics={PHYSICS} burst={BURST} yOffset={0.9} />;
}
