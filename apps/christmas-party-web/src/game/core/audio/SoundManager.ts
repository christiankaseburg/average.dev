import { settingsStore } from '../../../settings/settingsStore';
import { SYNTHS, type SynthKey } from './synths';

/**
 * Sound plug-in point. To add a sound:
 *  1. add its key to `SoundKey` and one entry to `SOUND_REGISTRY` below
 *     (`file`: optional URL under /assets/audio/, `synth`: WebAudio fallback or null),
 *  2. reference it from `EVENT_MAP` (events/eventMap.ts), or call `soundManager.play('<key>')`.
 *
 * Resolution order on play: decoded file → synth fallback → silence. A missing or broken file
 * (404, wrong content type, decode error) silently falls back; audio problems never throw.
 */
export type SoundKey =
  | 'push'
  | 'push_hit'
  | 'knockdown'
  | 'tile_shake'
  | 'tile_fall'
  | 'eliminated'
  | 'finish'
  | 'countdown_tick'
  | 'countdown_go'
  | 'checkpoint'
  | 'round_end'
  | 'jump'
  | 'respawn'
  | 'item_roulette'
  | 'item_get'
  | 'item_use'
  | 'boost'
  | 'spinout'
  | 'shield_break'
  | 'lap'
  | 'bump'
  | 'feast_chomp'
  | 'feast_big_eat'
  | 'feast_tier_up'
  | 'feast_dash'
  | 'feast_star';

export interface SoundSource {
  file: string | null;
  synth: SynthKey | null;
  /** Per-sound gain multiplier (default 1). */
  gain?: number;
  /** Minimum ms between two plays of this sound (e.g. many tiles shaking at once). */
  cooldownMs?: number;
}

export const SOUND_REGISTRY: Readonly<Record<SoundKey, SoundSource>> = {
  push: { file: '/assets/audio/push.mp3', synth: 'whoosh' },
  push_hit: { file: null, synth: 'pop' },
  knockdown: { file: '/assets/audio/boing.mp3', synth: 'boing' },
  tile_shake: { file: null, synth: 'rattle', cooldownMs: 120, gain: 0.7 },
  tile_fall: { file: null, synth: 'whoosh', cooldownMs: 90, gain: 0.6 },
  eliminated: { file: null, synth: 'splash' },
  finish: { file: '/assets/audio/finish.mp3', synth: 'jingle' },
  countdown_tick: { file: null, synth: 'blip' },
  countdown_go: { file: '/assets/audio/go.mp3', synth: 'go' },
  checkpoint: { file: null, synth: 'jingle', gain: 0.6 },
  round_end: { file: null, synth: 'cheer' },
  jump: { file: null, synth: 'pop', gain: 0.35, cooldownMs: 150 },
  respawn: { file: null, synth: 'pop', gain: 0.5 },
  item_roulette: { file: null, synth: 'blip', gain: 0.6, cooldownMs: 200 },
  item_get: { file: null, synth: 'jingle', gain: 0.55 },
  item_use: { file: null, synth: 'whoosh', gain: 0.7 },
  boost: { file: null, synth: 'whoosh', gain: 1, cooldownMs: 250 },
  spinout: { file: null, synth: 'boing', gain: 0.9 },
  shield_break: { file: null, synth: 'pop', gain: 0.9 },
  lap: { file: null, synth: 'jingle', gain: 0.8 },
  bump: { file: null, synth: 'pop', gain: 0.85, cooldownMs: 120 },
  feast_chomp: { file: null, synth: 'feast_chomp', gain: 0.8, cooldownMs: 60 },
  feast_big_eat: { file: null, synth: 'feast_big_eat', gain: 0.95 },
  feast_tier_up: { file: null, synth: 'feast_tier_up', gain: 0.9 },
  feast_dash: { file: null, synth: 'feast_dash', gain: 0.75, cooldownMs: 180 },
  feast_star: { file: null, synth: 'feast_star', gain: 0.85 },
};

export const ALL_SOUND_KEYS = Object.keys(SOUND_REGISTRY) as SoundKey[];

export interface SoundManagerDeps {
  /** Returns an AudioContext or null when WebAudio is unavailable. */
  createContext?: () => AudioContext | null;
  fetchFn?: typeof fetch;
  /** 0..1 */
  getVolume?: () => number;
  nowMs?: () => number;
  registry?: Readonly<Record<string, SoundSource>>;
}

function defaultCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private ctxFailed = false;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly failedFiles = new Set<string>();
  private readonly lastPlayed = new Map<string, number>();
  private readonly createContext: () => AudioContext | null;
  private readonly fetchFn: typeof fetch | undefined;
  private readonly getVolume: () => number;
  private readonly nowMs: () => number;
  private readonly registry: Readonly<Record<string, SoundSource>>;
  private preloading: Promise<void> | null = null;

  constructor(deps: SoundManagerDeps = {}) {
    this.createContext = deps.createContext ?? defaultCreateContext;
    this.fetchFn = deps.fetchFn ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
    this.getVolume = deps.getVolume ?? (() => settingsStore.get().sfxVolume);
    this.nowMs = deps.nowMs ?? (() => Date.now());
    this.registry = deps.registry ?? SOUND_REGISTRY;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx || this.ctxFailed) return this.ctx;
    try {
      this.ctx = this.createContext();
    } catch {
      this.ctx = null;
    }
    if (!this.ctx) this.ctxFailed = true;
    return this.ctx;
  }

  /** Call from a user gesture: creates/resumes the AudioContext. Never throws. */
  unlock(): void {
    try {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    } catch {
      /* audio unavailable */
    }
  }

  /** Unlocks audio on the first user gesture (browsers block audio before that). */
  installUnlockListeners(target: Window = window): () => void {
    const events = ['pointerdown', 'keydown', 'touchend'] as const;
    const handler = (): void => this.unlock();
    events.forEach((name) => target.addEventListener(name, handler, { passive: true }));
    return () => events.forEach((name) => target.removeEventListener(name, handler));
  }

  /** True once a decoded audio file is cached for `key`. */
  hasFile(key: string): boolean {
    return this.buffers.has(key);
  }

  /** Tries to load every registered audio file. Missing/broken files are ignored. */
  preload(): Promise<void> {
    if (!this.preloading) {
      const loads = Object.entries(this.registry).map(([key, source]) => this.loadFile(key, source));
      this.preloading = Promise.all(loads).then(() => undefined);
    }
    return this.preloading;
  }

  private async loadFile(key: string, source: SoundSource): Promise<void> {
    if (!source.file || this.failedFiles.has(key) || this.buffers.has(key)) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.fetchFn) throw new Error('audio unavailable');
      const res = await this.fetchFn(source.file);
      const type = res.headers?.get?.('content-type') ?? '';
      if (!res.ok || type.includes('text/html')) throw new Error('missing audio file');
      const data = await res.arrayBuffer();
      this.buffers.set(key, await ctx.decodeAudioData(data));
    } catch {
      this.failedFiles.add(key);
    }
  }

  /** Plays a sound. Safe to call at any time; never throws. */
  play(key: SoundKey, gainMultiplier = 1): void {
    try {
      this.playUnsafe(key, gainMultiplier);
    } catch {
      /* audio must never break the game */
    }
  }

  private playUnsafe(key: string, gainMultiplier: number): void {
    const source = this.registry[key];
    if (!source) return;
    const volume = this.getVolume();
    if (!(volume > 0)) return;
    if (!this.passesCooldown(key, source)) return;

    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const master = ctx.createGain();
    master.gain.value = Math.min(1, volume) * (source.gain ?? 1) * gainMultiplier;
    master.connect(ctx.destination);
    const t = ctx.currentTime;

    const buffer = this.buffers.get(key);
    if (buffer) {
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(master);
      node.start(t);
      return;
    }
    if (source.synth) SYNTHS[source.synth](ctx, master, t);
  }

  private passesCooldown(key: string, source: SoundSource): boolean {
    if (!source.cooldownMs) return true;
    const now = this.nowMs();
    const last = this.lastPlayed.get(key);
    if (last !== undefined && now - last < source.cooldownMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  dispose(): void {
    this.buffers.clear();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}

/** Shared instance used by the game. Audio unlocks on the first user gesture anywhere. */
export const soundManager = new SoundManager();
if (typeof window !== 'undefined') soundManager.installUnlockListeners(window);
