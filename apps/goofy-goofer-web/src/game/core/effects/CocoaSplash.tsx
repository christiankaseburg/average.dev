import { BurstEffect } from './BurstEffect';
import { makePalette, type BurstConfig, type ParticleSystemOptions } from './ParticleSystem';
import type { EffectProps } from './effectTypes';

const PHYSICS: ParticleSystemOptions = { gravity: 15, drag: 0.4 };

const BURST: BurstConfig = {
  count: 34,
  speed: [0.6, 3.2],
  up: [5, 9.5],
  life: [0.7, 1.2],
  size: [0.18, 0.36],
  palette: makePalette(['#6b3a1d', '#8a4b24', '#4b2711', '#f5e6d0']),
  radius: 0.3,
  grow: 0.7,
};

/** Surface height of the cocoa lake (Frosty Tiles) where the splash is spawned. */
export const COCOA_SURFACE_Y = -3.05;

/** Droplet burst when a player falls into the hot cocoa. */
export function CocoaSplash(props: EffectProps) {
  return (
    <BurstEffect
      {...props}
      effectKey="cocoa_splash"
      capacity={140}
      physics={PHYSICS}
      burst={BURST}
      fixedY={COCOA_SURFACE_Y + 0.1}
    />
  );
}
