import { CocoaSplash } from './CocoaSplash';
import { Confetti } from './Confetti';
import { DizzyStars } from './DizzyStars';
import { FeastCrumbs } from './FeastBursts';
import { BoostBurst, ShieldShatter } from './RaceBursts';
import { SnowPuff } from './SnowPuff';
import { Sparkle } from './Sparkle';
import type { EffectComponent, EffectKey } from './effectTypes';

/**
 * Effect plug-in point. To add an effect:
 *  1. add its key to `EffectKey` (effectTypes.ts),
 *  2. add ONE entry here (a component that owns its pooled meshes and listens to
 *     `runtime.emitter.on(key, ...)`; see BurstEffect for the easy particle case),
 *  3. reference the key from `EVENT_MAP` (events/eventMap.ts).
 */
export const EFFECT_REGISTRY: Record<EffectKey, EffectComponent> = {
  dizzy_stars: DizzyStars,
  snow_puff: SnowPuff,
  cocoa_splash: CocoaSplash,
  confetti: Confetti,
  sparkle: Sparkle,
  boost_burst: BoostBurst,
  shield_shatter: ShieldShatter,
  feast_crumbs: FeastCrumbs,
};

export const EFFECT_KEYS = Object.keys(EFFECT_REGISTRY) as EffectKey[];
