import { EFFECT_KEYS, EFFECT_REGISTRY } from './EffectRegistry';
import type { EffectProps } from './effectTypes';

/** Mounts every registered effect once; each owns its own pool. Rendered inside the Canvas. */
export function EffectsLayer({ runtime, playerIds }: EffectProps) {
  return (
    <>
      {EFFECT_KEYS.map((key) => {
        const Effect = EFFECT_REGISTRY[key];
        return <Effect key={key} runtime={runtime} playerIds={playerIds} />;
      })}
    </>
  );
}
