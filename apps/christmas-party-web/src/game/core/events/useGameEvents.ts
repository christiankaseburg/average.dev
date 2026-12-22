import { useEffect } from 'react';
import type { GameEvent } from '@average.dev/christmas-party-shared';
import { soundManager, type SoundKey } from '../audio/SoundManager';
import type { EffectKey, EffectTrigger } from '../effects/effectTypes';
import type { GameRuntime } from '../runtime';
import { effectsOf, mappingFor } from './eventMap';

export interface EventDispatchDeps {
  playSound(key: SoundKey): void;
  emitEffect(key: EffectKey, trigger: EffectTrigger): void;
  /** Writes the world position for a transform id (`p:...` / `e:...`). False if unknown. */
  resolve(anchor: string, out: EffectTrigger): boolean;
}

/** Pure dispatcher (unit-tested): maps one event to its sound and effect(s). */
export function dispatchGameEvent(event: GameEvent, deps: EventDispatchDeps): void {
  const mapping = mappingFor(event);
  if (!mapping) return;
  if (mapping.sound) deps.playSound(mapping.sound);

  const effects = effectsOf(mapping);
  if (effects.length === 0 || !mapping.anchor) return;
  const anchor = mapping.anchor(event);
  const trigger: EffectTrigger = { x: 0, y: 0, z: 0, targetId: anchor.startsWith('p:') ? anchor.slice(2) : undefined };
  if (!deps.resolve(anchor, trigger)) return;
  for (const key of effects) deps.emitEffect(key, trigger);
}

/** Creates the runtime-bound dependencies for `dispatchGameEvent`. */
export function createEventDeps(runtime: GameRuntime): EventDispatchDeps {
  return {
    playSound: (key) => soundManager.play(key),
    emitEffect: (key, trigger) => runtime.emitter.emit(key, trigger),
    resolve: (anchor, out) => {
      const id = anchor.slice(2);
      if (anchor.startsWith('p:')) {
        const pose = runtime.poses.get(id);
        if (!pose?.valid) return false;
        out.x = pose.x;
        out.y = pose.y;
        out.z = pose.z;
        return true;
      }
      const sample = runtime.store.transforms.latest(anchor);
      if (!sample) return false;
      out.x = sample.x;
      out.y = sample.y;
      out.z = sample.z;
      return true;
    },
  };
}

/** Subscribes to server game events for the lifetime of the canvas. */
export function useGameEvents(runtime: GameRuntime): void {
  useEffect(() => {
    const deps = createEventDeps(runtime);
    return runtime.store.onGameEvent((event) => dispatchGameEvent(event, deps));
  }, [runtime]);
}
