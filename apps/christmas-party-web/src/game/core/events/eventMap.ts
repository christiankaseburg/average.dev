import type { GameEvent } from '@average.dev/christmas-party-shared';
import type { SoundKey } from '../audio/SoundManager';
import type { EffectKey } from '../effects/effectTypes';

/**
 * Server `GameEvent` → sound + in-world effect.
 *
 * To hook up a new sound or effect:
 *  1. register it (`SOUND_REGISTRY` in audio/SoundManager.ts, `EFFECT_REGISTRY` in
 *     effects/EffectRegistry.ts),
 *  2. add ONE line below for the event that should trigger it.
 * Events with nothing to show map to an explicit `null` (the coverage test enforces that every
 * `GameEvent['type']` has an entry).
 */
export interface EventMapping<E extends GameEvent> {
  sound?: SoundKey;
  effect?: EffectKey | readonly EffectKey[];
  /** Transform id the effect appears at: `p:<sessionId>` (player) or `e:<entityId>` (entity). */
  anchor?: (event: E) => string;
}

export type EventMap = {
  [K in GameEvent['type']]: EventMapping<Extract<GameEvent, { type: K }>> | null;
};

export const EVENT_MAP: EventMap = {
  push_hit: { sound: 'push_hit', effect: 'snow_puff', anchor: (e) => `p:${e.targetId}` },
  push_miss: { sound: 'push' },
  knockdown: { sound: 'knockdown', effect: 'dizzy_stars', anchor: (e) => `p:${e.sessionId}` },
  eliminated: { sound: 'eliminated', effect: 'cocoa_splash', anchor: (e) => `p:${e.sessionId}` },
  respawn: { sound: 'respawn', effect: 'sparkle', anchor: (e) => `p:${e.sessionId}` },
  tile_shake: { sound: 'tile_shake' },
  tile_fall: { sound: 'tile_fall', effect: 'snow_puff', anchor: (e) => `e:${e.entityId}` },
  checkpoint: { sound: 'checkpoint', effect: 'sparkle', anchor: (e) => `p:${e.sessionId}` },
  finish: { sound: 'finish', effect: ['sparkle', 'confetti'], anchor: (e) => `p:${e.sessionId}` },
  countdown: { sound: 'countdown_tick' },
  go: { sound: 'countdown_go' },
  round_end: { sound: 'round_end' },
  item_pickup: { sound: 'item_roulette', effect: 'sparkle', anchor: (e) => `p:${e.sessionId}` },
  item_ready: { sound: 'item_get' },
  item_use: { sound: 'item_use' },
  boost: { sound: 'boost', effect: 'boost_burst', anchor: (e) => `p:${e.sessionId}` },
  spinout: { sound: 'spinout', effect: 'dizzy_stars', anchor: (e) => `p:${e.sessionId}` },
  shield_block: { sound: 'shield_break', effect: 'shield_shatter', anchor: (e) => `p:${e.sessionId}` },
  bump: { sound: 'bump', effect: 'snow_puff', anchor: (e) => `p:${e.sessionId}` },
  lap: { sound: 'lap', effect: 'sparkle', anchor: (e) => `p:${e.sessionId}` },
  feast_eat_item: { sound: 'feast_chomp', effect: 'feast_crumbs', anchor: (e) => `e:${e.entityId}` },
  feast_eat_player: { sound: 'feast_big_eat', effect: ['confetti', 'sparkle'], anchor: (e) => `p:${e.eaterId}` },
  feast_tier_up: { sound: 'feast_tier_up', effect: ['sparkle', 'confetti'], anchor: (e) => `p:${e.sessionId}` },
  feast_dash: { sound: 'feast_dash', effect: 'snow_puff', anchor: (e) => `p:${e.sessionId}` },
  feast_star_buff: { sound: 'feast_star', effect: 'sparkle', anchor: (e) => `p:${e.sessionId}` },
  feast_drop: { sound: 'item_get' },
};

/** Looks up the mapping for an event (typed access across the discriminated union). */
export function mappingFor(event: GameEvent): EventMapping<GameEvent> | null {
  return EVENT_MAP[event.type] as EventMapping<GameEvent> | null;
}

export function effectsOf(mapping: EventMapping<GameEvent>): readonly EffectKey[] {
  if (!mapping.effect) return [];
  return typeof mapping.effect === 'string' ? [mapping.effect] : mapping.effect;
}
