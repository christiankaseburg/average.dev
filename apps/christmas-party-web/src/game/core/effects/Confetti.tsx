import { BurstEffect } from './BurstEffect';
import { makePalette, type BurstConfig, type ParticleSystemOptions } from './ParticleSystem';
import { CONFETTI_COLORS } from './confettiColors';
import type { EffectProps } from './effectTypes';

const PHYSICS: ParticleSystemOptions = { gravity: 6, drag: 1.4 };

const BURST: BurstConfig = {
  count: 70,
  speed: [1.5, 5],
  up: [4, 8],
  life: [1.4, 2.4],
  size: [0.14, 0.26],
  palette: makePalette(CONFETTI_COLORS),
  radius: 0.4,
  grow: 1,
};

/** Confetti burst (finish line). Reusable: emit `confetti` triggers from anywhere in the canvas. */
export function Confetti(props: EffectProps) {
  return (
    <BurstEffect {...props} effectKey="confetti" capacity={260} physics={PHYSICS} burst={BURST} yOffset={1.4} />
  );
}
