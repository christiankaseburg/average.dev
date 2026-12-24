import { describe, expect, it, vi } from 'vitest';
import { ALL_SOUND_KEYS, SOUND_REGISTRY, SoundManager, type SoundKey } from './SoundManager';

class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

function fakeNode() {
  return { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), buffer: null as unknown };
}

function makeContext(state: 'running' | 'suspended' = 'running') {
  const counters = { oscillators: 0, bufferSources: 0 };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    createGain: () => ({ gain: new FakeParam(), connect: vi.fn() }),
    createOscillator: () => {
      counters.oscillators += 1;
      return { ...fakeNode(), type: 'sine', frequency: new FakeParam() };
    },
    createBiquadFilter: () => ({ ...fakeNode(), type: 'lowpass', frequency: new FakeParam(), Q: new FakeParam() }),
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => {
      counters.bufferSources += 1;
      return fakeNode();
    },
    decodeAudioData: vi.fn(() => Promise.resolve({ duration: 1 })),
  };
  return { ctx: ctx as unknown as AudioContext, counters, raw: ctx };
}

function response(ok: boolean, contentType: string): Response {
  return {
    ok,
    headers: new Headers({ 'content-type': contentType }),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  } as unknown as Response;
}

describe('SOUND_REGISTRY', () => {
  it('contains every required sound key', () => {
    const required: SoundKey[] = [
      'push',
      'push_hit',
      'knockdown',
      'tile_shake',
      'tile_fall',
      'eliminated',
      'finish',
      'countdown_tick',
      'countdown_go',
      'checkpoint',
      'round_end',
      'jump',
    ];
    required.forEach((key) => expect(ALL_SOUND_KEYS).toContain(key));
    ALL_SOUND_KEYS.forEach((key) => {
      const source = SOUND_REGISTRY[key];
      expect(source.file === null || source.file.startsWith('/assets/audio/')).toBe(true);
    });
  });
});

describe('SoundManager', () => {
  it('never throws when WebAudio is unavailable', () => {
    const manager = new SoundManager({ createContext: () => null, getVolume: () => 1 });
    expect(() => manager.play('push')).not.toThrow();
    expect(() => manager.unlock()).not.toThrow();
  });

  it('never throws when the context constructor throws', () => {
    const manager = new SoundManager({
      createContext: () => {
        throw new Error('blocked');
      },
      getVolume: () => 1,
    });
    expect(() => manager.play('knockdown')).not.toThrow();
  });

  it('falls back to the synth when the audio file is missing (404)', async () => {
    const { ctx, counters } = makeContext();
    const fetchFn = vi.fn(() => Promise.resolve(response(false, 'text/plain')));
    const manager = new SoundManager({
      createContext: () => ctx,
      fetchFn: fetchFn as unknown as typeof fetch,
      getVolume: () => 1,
    });
    await manager.preload();
    expect(fetchFn).toHaveBeenCalled();
    expect(manager.hasFile('push')).toBe(false);
    manager.play('push');
    expect(counters.oscillators + counters.bufferSources).toBeGreaterThan(0);
    expect(counters.bufferSources).toBe(1); // whoosh = filtered noise burst
  });

  it('treats an html 200 (SPA fallback) and decode errors as missing', async () => {
    const { ctx, raw } = makeContext();
    const fetchFn = vi.fn(() => Promise.resolve(response(true, 'text/html')));
    const manager = new SoundManager({
      createContext: () => ctx,
      fetchFn: fetchFn as unknown as typeof fetch,
      getVolume: () => 1,
    });
    await manager.preload();
    expect(manager.hasFile('knockdown')).toBe(false);
    expect(raw.decodeAudioData).not.toHaveBeenCalled();

    const broken = makeContext();
    broken.raw.decodeAudioData = vi.fn(() => Promise.reject(new Error('bad data')));
    const m2 = new SoundManager({
      createContext: () => broken.ctx,
      fetchFn: vi.fn(() => Promise.resolve(response(true, 'audio/mpeg'))) as unknown as typeof fetch,
      getVolume: () => 1,
    });
    await m2.preload();
    expect(m2.hasFile('knockdown')).toBe(false);
    expect(() => m2.play('knockdown')).not.toThrow();
    expect(broken.counters.oscillators).toBeGreaterThan(0);
  });

  it('plays a loaded file instead of the synth', async () => {
    const { ctx, counters } = makeContext();
    const manager = new SoundManager({
      createContext: () => ctx,
      fetchFn: vi.fn(() => Promise.resolve(response(true, 'audio/mpeg'))) as unknown as typeof fetch,
      getVolume: () => 1,
    });
    await manager.preload();
    expect(manager.hasFile('knockdown')).toBe(true);
    manager.play('knockdown');
    expect(counters.bufferSources).toBe(1);
    expect(counters.oscillators).toBe(0);
  });

  it('is silent for a sound with neither file nor synth, and at zero volume', () => {
    const { ctx, counters } = makeContext();
    const silent = new SoundManager({
      createContext: () => ctx,
      getVolume: () => 1,
      registry: { music: { file: null, synth: null } },
    });
    silent.play('music' as SoundKey);
    expect(counters.oscillators + counters.bufferSources).toBe(0);

    const muted = new SoundManager({ createContext: () => ctx, getVolume: () => 0 });
    muted.play('jingle' as SoundKey);
    muted.play('finish');
    expect(counters.oscillators + counters.bufferSources).toBe(0);
  });

  it('does not play while the context is suspended (before a user gesture)', () => {
    const { ctx, counters } = makeContext('suspended');
    const manager = new SoundManager({ createContext: () => ctx, getVolume: () => 1 });
    manager.play('finish');
    expect(counters.oscillators).toBe(0);
    manager.unlock();
    expect((ctx as unknown as { resume: () => void }).resume).toHaveBeenCalled();
  });

  it('applies per-sound cooldowns', () => {
    const { ctx, counters } = makeContext();
    let now = 1000;
    const manager = new SoundManager({ createContext: () => ctx, getVolume: () => 1, nowMs: () => now });
    manager.play('tile_shake');
    const first = counters.bufferSources;
    manager.play('tile_shake');
    expect(counters.bufferSources).toBe(first);
    now += 500;
    manager.play('tile_shake');
    expect(counters.bufferSources).toBeGreaterThan(first);
  });
});
