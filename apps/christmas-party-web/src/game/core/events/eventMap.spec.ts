import { describe, expect, it, vi, type Mock } from 'vitest';
import type { GameEvent } from '@average.dev/christmas-party-shared';
import { ALL_SOUND_KEYS, SOUND_REGISTRY } from '../audio/SoundManager';
import { EFFECT_KEYS } from '../effects/EffectRegistry';
import { EVENT_MAP, effectsOf, mappingFor } from './eventMap';
import { dispatchGameEvent, type EventDispatchDeps } from './useGameEvents';

/** One sample of every GameEvent; adding a union member without a sample is a type error. */
const SAMPLES: { [K in GameEvent['type']]: Extract<GameEvent, { type: K }> } = {
  push_hit: { type: 'push_hit', attackerId: 'a', targetId: 'b' },
  push_miss: { type: 'push_miss', attackerId: 'a' },
  knockdown: { type: 'knockdown', sessionId: 'a', source: 'sweeper_1' },
  eliminated: { type: 'eliminated', sessionId: 'a', placement: 2 },
  respawn: { type: 'respawn', sessionId: 'a' },
  tile_shake: { type: 'tile_shake', entityId: 'tile_0_0' },
  tile_fall: { type: 'tile_fall', entityId: 'tile_0_0' },
  checkpoint: { type: 'checkpoint', sessionId: 'a', index: 1 },
  finish: { type: 'finish', sessionId: 'a', placement: 1 },
  countdown: { type: 'countdown', value: 3 },
  go: { type: 'go' },
  round_end: { type: 'round_end', minigameId: 'frosty_tiles' },
  item_pickup: { type: 'item_pickup', sessionId: 'a', entityId: 'box_0_0' },
  item_ready: { type: 'item_ready', sessionId: 'a', item: 'snowball' },
  item_use: { type: 'item_use', sessionId: 'a', item: 'snowball' },
  boost: { type: 'boost', sessionId: 'a', kind: 'turbo' },
  spinout: { type: 'spinout', sessionId: 'a', source: 'trap' },
  shield_block: { type: 'shield_block', sessionId: 'a' },
  bump: { type: 'bump', sessionId: 'a', otherId: 'b', strength: 5 },
  lap: { type: 'lap', sessionId: 'a', lap: 2, final: false },
  feast_eat_item: {
    type: 'feast_eat_item',
    sessionId: 'a',
    entityId: 't1_0',
    kind: 'peppermint',
    tier: 1,
    points: 1,
    eaterX: 0,
    eaterZ: 0,
  },
  feast_eat_player: { type: 'feast_eat_player', eaterId: 'a', victimId: 'b', points: 8 },
  feast_tier_up: { type: 'feast_tier_up', sessionId: 'a', tier: 2 },
  feast_dash: { type: 'feast_dash', sessionId: 'a' },
  feast_star_buff: { type: 'feast_star_buff', sessionId: 'a' },
  feast_drop: { type: 'feast_drop', count: 3 },
};

interface MockDeps extends EventDispatchDeps {
  playSound: Mock<EventDispatchDeps['playSound']>;
  emitEffect: Mock<EventDispatchDeps['emitEffect']>;
  resolve: Mock<EventDispatchDeps['resolve']>;
}

function makeDeps(known = true): MockDeps {
  return {
    playSound: vi.fn<EventDispatchDeps['playSound']>(),
    emitEffect: vi.fn<EventDispatchDeps['emitEffect']>(),
    resolve: vi.fn<EventDispatchDeps['resolve']>((_anchor, out) => {
      out.x = 1;
      out.y = 2;
      out.z = 3;
      return known;
    }),
  };
}

describe('EVENT_MAP', () => {
  it('has an entry (or an explicit null) for every GameEvent type', () => {
    for (const type of Object.keys(SAMPLES) as GameEvent['type'][]) {
      expect(Object.prototype.hasOwnProperty.call(EVENT_MAP, type)).toBe(true);
    }
    expect(Object.keys(EVENT_MAP).sort()).toEqual(Object.keys(SAMPLES).sort());
  });

  it('only references registered sounds and effects, and effects have anchors', () => {
    for (const event of Object.values(SAMPLES)) {
      const mapping = mappingFor(event);
      if (!mapping) continue;
      if (mapping.sound) expect(ALL_SOUND_KEYS).toContain(mapping.sound);
      if (mapping.sound) expect(SOUND_REGISTRY[mapping.sound]).toBeDefined();
      const effects = effectsOf(mapping);
      effects.forEach((key) => expect(EFFECT_KEYS).toContain(key));
      if (effects.length > 0) expect(mapping.anchor).toBeTypeOf('function');
    }
  });
});

describe('dispatchGameEvent', () => {
  it('plays the sound and emits the effect at the resolved anchor', () => {
    const deps = makeDeps();
    dispatchGameEvent(SAMPLES.eliminated, deps);
    expect(deps.playSound).toHaveBeenCalledWith('eliminated');
    expect(deps.resolve).toHaveBeenCalledWith('p:a', expect.any(Object));
    expect(deps.emitEffect).toHaveBeenCalledWith(
      'cocoa_splash',
      expect.objectContaining({ x: 1, y: 2, z: 3, targetId: 'a' }),
    );
  });

  it('targets the pushed player for push_hit and the tile entity for tile_fall', () => {
    const deps = makeDeps();
    dispatchGameEvent(SAMPLES.push_hit, deps);
    expect(deps.resolve).toHaveBeenCalledWith('p:b', expect.any(Object));
    dispatchGameEvent(SAMPLES.tile_fall, deps);
    expect(deps.resolve).toHaveBeenCalledWith('e:tile_0_0', expect.any(Object));
  });

  it('emits every effect of a multi-effect event (finish)', () => {
    const deps = makeDeps();
    dispatchGameEvent(SAMPLES.finish, deps);
    const keys = deps.emitEffect.mock.calls.map((c) => c[0]);
    expect(keys).toEqual(['sparkle', 'confetti']);
  });

  it('still plays the sound when the anchor position is unknown, and handles sound-only events', () => {
    const deps = makeDeps(false);
    dispatchGameEvent(SAMPLES.knockdown, deps);
    expect(deps.playSound).toHaveBeenCalledWith('knockdown');
    expect(deps.emitEffect).not.toHaveBeenCalled();

    const sound = makeDeps();
    dispatchGameEvent(SAMPLES.tile_shake, sound);
    expect(sound.playSound).toHaveBeenCalledWith('tile_shake');
    expect(sound.resolve).not.toHaveBeenCalled();
    expect(sound.emitEffect).not.toHaveBeenCalled();
  });
});
