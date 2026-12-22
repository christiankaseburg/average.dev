import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { ParticleSystem, type BurstConfig, type ParticleSystemOptions } from './ParticleSystem';
import type { EffectKey, EffectProps } from './effectTypes';

export interface BurstEffectProps extends EffectProps {
  effectKey: EffectKey;
  /** Max simultaneous particles at quality scale 1. */
  capacity: number;
  physics: ParticleSystemOptions;
  burst: BurstConfig;
  /** Added to the trigger's y (e.g. head height for confetti). */
  yOffset?: number;
  /** Pin the burst to this y regardless of the trigger (e.g. the cocoa surface). */
  fixedY?: number;
}

/**
 * Generic pooled burst effect: one `ParticleSystem` (one draw call) listening for
 * `effectKey` triggers. Capacity and burst size scale with the quality tier.
 */
export function BurstEffect({
  runtime,
  effectKey,
  capacity,
  physics,
  burst,
  yOffset = 0,
  fixedY,
}: BurstEffectProps) {
  const scale = runtime.quality.particleScale;
  const system = useMemo(
    () => new ParticleSystem(Math.max(24, Math.round(capacity * scale)), physics),
    [capacity, scale, physics],
  );
  const scaledBurst = useMemo<BurstConfig>(
    () => ({ ...burst, count: Math.max(3, Math.round(burst.count * scale)) }),
    [burst, scale],
  );

  useEffect(() => {
    const off = runtime.emitter.on(effectKey, (t) => {
      system.emit(t.x, fixedY ?? t.y + yOffset, t.z, scaledBurst);
    });
    return off;
  }, [runtime, effectKey, system, scaledBurst, yOffset, fixedY]);

  useEffect(() => () => system.dispose(), [system]);

  useFrame((state, dt) => {
    system.setViewport(state.size.height, state.gl.getPixelRatio(), state.camera);
    system.update(Math.min(dt, 0.1));
  });

  return <primitive object={system.points} />;
}
