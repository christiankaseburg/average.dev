import { describe, expect, it } from 'vitest';
import { ParticleSystem, makePalette, type BurstConfig } from './ParticleSystem';
import { EffectEmitter } from './effectTypes';
import { EFFECT_KEYS, EFFECT_REGISTRY } from './EffectRegistry';

const BURST: BurstConfig = {
  count: 5,
  speed: [1, 2],
  up: [1, 2],
  life: [0.2, 0.3],
  size: [0.2, 0.3],
  palette: makePalette(['#ffffff', '#ff0000']),
  radius: 0.1,
  grow: 1,
};

describe('ParticleSystem', () => {
  it('emits into a fixed pool and expires particles without allocating', () => {
    const system = new ParticleSystem(8, { gravity: 5, drag: 1 });
    system.emit(0, 0, 0, BURST);
    expect(system.liveCount).toBe(5);
    system.update(0.1);
    expect(system.liveCount).toBe(5);
    system.update(0.3);
    expect(system.liveCount).toBe(0);
    system.dispose();
  });

  it('recycles the oldest particles when the pool is full', () => {
    const system = new ParticleSystem(6, { gravity: 0, drag: 0 });
    system.emit(0, 0, 0, BURST);
    system.emit(0, 0, 0, BURST);
    expect(system.liveCount).toBe(6);
    expect(system.capacity).toBe(6);
    system.dispose();
  });

  it('moves particles upward then pulls them down with gravity', () => {
    const system = new ParticleSystem(4, { gravity: 30, drag: 0 });
    system.emit(0, 1, 0, { ...BURST, count: 1, up: [5, 5], life: [2, 2] });
    const pos = system.points.geometry.getAttribute('position');
    system.update(0.05);
    const early = pos.getY(0);
    expect(early).toBeGreaterThan(1);
    for (let i = 0; i < 40; i += 1) system.update(0.05);
    expect(pos.getY(0)).toBeLessThan(early);
    system.dispose();
  });
});

describe('effects registry', () => {
  it('has a component for every effect key the spec requires', () => {
    for (const key of ['dizzy_stars', 'snow_puff', 'cocoa_splash', 'confetti', 'sparkle'] as const) {
      expect(EFFECT_KEYS).toContain(key);
      expect(typeof EFFECT_REGISTRY[key]).toBe('function');
    }
  });

  it('EffectEmitter delivers triggers per key and supports unsubscribe', () => {
    const emitter = new EffectEmitter();
    const seen: number[] = [];
    const off = emitter.on('snow_puff', (t) => seen.push(t.x));
    emitter.emit('snow_puff', { x: 1, y: 0, z: 0 });
    emitter.emit('confetti', { x: 2, y: 0, z: 0 });
    off();
    emitter.emit('snow_puff', { x: 3, y: 0, z: 0 });
    expect(seen).toEqual([1]);
  });
});
