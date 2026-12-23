import type { ComponentType } from 'react';
import type { GameRuntime } from '../runtime';

/**
 * Keys of the in-world effects. To add one:
 *  1. add the key here,
 *  2. add a component to `EFFECT_REGISTRY` (EffectRegistry.ts),
 *  3. reference it from `EVENT_MAP` (events/eventMap.ts).
 */
export type EffectKey =
  | 'dizzy_stars'
  | 'snow_puff'
  | 'cocoa_splash'
  | 'confetti'
  | 'sparkle'
  | 'boost_burst'
  | 'shield_shatter'
  | 'feast_crumbs';

export interface EffectTrigger {
  /** World position of the effect origin (feet / surface). */
  x: number;
  y: number;
  z: number;
  /** Optional session id the effect belongs to (e.g. dizzy stars follow this player). */
  targetId?: string;
}

export type EffectListener = (trigger: EffectTrigger) => void;

/** Tiny pub/sub used to hand triggers from the event system to the long-lived effect pools. */
export class EffectEmitter {
  private readonly listeners = new Map<EffectKey, Set<EffectListener>>();

  on(key: EffectKey, listener: EffectListener): () => void {
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(listener);
    return () => set?.delete(listener);
  }

  emit(key: EffectKey, trigger: EffectTrigger): void {
    this.listeners.get(key)?.forEach((listener) => listener(trigger));
  }
}

/**
 * Every effect component is mounted ONCE per round (inside the Canvas), owns its pooled
 * geometry, and reacts to triggers from `runtime.emitter` (and/or to player poses).
 */
export interface EffectProps {
  runtime: GameRuntime;
  /** Session ids of the players in this round (stable for the round). */
  playerIds: readonly string[];
}

export type EffectComponent = ComponentType<EffectProps>;
