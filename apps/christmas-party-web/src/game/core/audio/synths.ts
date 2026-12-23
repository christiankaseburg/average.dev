/**
 * WebAudio-synthesized placeholder sounds: every sound in the game works without a single audio
 * file. Each synth schedules a few oscillators / a noise burst on `ctx` into `out`, starting at
 * `t`. They must only use basic nodes (oscillator, gain, biquad, buffer source).
 */
export type SynthKey =
  | 'boing'
  | 'whoosh'
  | 'pop'
  | 'rattle'
  | 'splash'
  | 'jingle'
  | 'blip'
  | 'go'
  | 'cheer'
  | 'feast_chomp'
  | 'feast_big_eat'
  | 'feast_tier_up'
  | 'feast_dash'
  | 'feast_star';

export type SynthFn = (ctx: AudioContext, out: AudioNode, t: number) => void;

interface ToneOptions {
  type: OscillatorType;
  from: number;
  to?: number;
  start: number;
  duration: number;
  gain: number;
}

function tone(ctx: AudioContext, out: AudioNode, o: ToneOptions): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = o.type;
  osc.frequency.setValueAtTime(o.from, o.start);
  if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(o.to, o.start + o.duration);
  gain.gain.setValueAtTime(0.0001, o.start);
  gain.gain.exponentialRampToValueAtTime(o.gain, o.start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, o.start + o.duration);
  osc.connect(gain);
  gain.connect(out);
  osc.start(o.start);
  osc.stop(o.start + o.duration + 0.02);
}

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1));
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

interface NoiseOptions {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  start: number;
  duration: number;
  gain: number;
}

function noise(ctx: AudioContext, out: AudioNode, o: NoiseOptions): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter;
  filter.Q.value = o.q ?? 1;
  filter.frequency.setValueAtTime(o.from, o.start);
  if (o.to !== undefined) filter.frequency.exponentialRampToValueAtTime(o.to, o.start + o.duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, o.start);
  gain.gain.exponentialRampToValueAtTime(o.gain, o.start + Math.min(0.03, o.duration / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, o.start + o.duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  src.start(o.start);
  src.stop(o.start + o.duration + 0.02);
}

const NOTE = { C6: 1046.5, E6: 1318.5, G6: 1568, C7: 2093 } as const;

export const SYNTHS: Readonly<Record<SynthKey, SynthFn>> = {
  boing: (ctx, out, t) => {
    tone(ctx, out, { type: 'sine', from: 160, to: 560, start: t, duration: 0.09, gain: 0.5 });
    tone(ctx, out, { type: 'sine', from: 560, to: 190, start: t + 0.09, duration: 0.32, gain: 0.45 });
    tone(ctx, out, { type: 'triangle', from: 320, to: 120, start: t, duration: 0.4, gain: 0.2 });
  },
  whoosh: (ctx, out, t) => {
    noise(ctx, out, { filter: 'bandpass', from: 500, to: 2200, q: 0.8, start: t, duration: 0.22, gain: 0.5 });
  },
  pop: (ctx, out, t) => {
    tone(ctx, out, { type: 'sine', from: 720, to: 140, start: t, duration: 0.12, gain: 0.6 });
    noise(ctx, out, { filter: 'highpass', from: 2400, start: t, duration: 0.05, gain: 0.25 });
  },
  rattle: (ctx, out, t) => {
    for (let i = 0; i < 4; i += 1) {
      noise(ctx, out, { filter: 'highpass', from: 1800 + i * 200, start: t + i * 0.05, duration: 0.04, gain: 0.3 });
    }
  },
  splash: (ctx, out, t) => {
    noise(ctx, out, { filter: 'lowpass', from: 2200, to: 300, start: t, duration: 0.55, gain: 0.6 });
    tone(ctx, out, { type: 'sine', from: 300, to: 700, start: t + 0.12, duration: 0.1, gain: 0.25 });
    tone(ctx, out, { type: 'sine', from: 250, to: 600, start: t + 0.25, duration: 0.12, gain: 0.2 });
  },
  jingle: (ctx, out, t) => {
    [NOTE.C6, NOTE.E6, NOTE.G6, NOTE.C7].forEach((freq, i) => {
      tone(ctx, out, { type: 'triangle', from: freq, start: t + i * 0.1, duration: 0.35, gain: 0.35 });
      tone(ctx, out, { type: 'sine', from: freq * 2, start: t + i * 0.1, duration: 0.25, gain: 0.1 });
    });
  },
  blip: (ctx, out, t) => {
    tone(ctx, out, { type: 'square', from: 880, start: t, duration: 0.09, gain: 0.25 });
  },
  go: (ctx, out, t) => {
    tone(ctx, out, { type: 'square', from: 660, start: t, duration: 0.12, gain: 0.25 });
    tone(ctx, out, { type: 'square', from: 990, start: t + 0.12, duration: 0.3, gain: 0.28 });
  },
  cheer: (ctx, out, t) => {
    noise(ctx, out, { filter: 'bandpass', from: 900, to: 1600, q: 0.6, start: t, duration: 0.7, gain: 0.45 });
    [523, 659, 784].forEach((freq, i) => {
      tone(ctx, out, { type: 'triangle', from: freq, to: freq * 1.5, start: t + i * 0.06, duration: 0.5, gain: 0.2 });
    });
  },
  feast_chomp: (ctx, out, t) => {
    tone(ctx, out, { type: 'sine', from: 420, to: 880, start: t, duration: 0.07, gain: 0.45 });
    tone(ctx, out, { type: 'triangle', from: 660, to: 280, start: t + 0.05, duration: 0.09, gain: 0.35 });
    noise(ctx, out, { filter: 'bandpass', from: 1400, to: 600, q: 1.2, start: t, duration: 0.06, gain: 0.22 });
  },
  feast_big_eat: (ctx, out, t) => {
    tone(ctx, out, { type: 'sine', from: 260, to: 110, start: t, duration: 0.14, gain: 0.55 });
    tone(ctx, out, { type: 'triangle', from: 523, to: 1046, start: t + 0.08, duration: 0.22, gain: 0.4 });
    tone(ctx, out, { type: 'sine', from: 1318, start: t + 0.18, duration: 0.25, gain: 0.25 });
  },
  feast_tier_up: (ctx, out, t) => {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      tone(ctx, out, { type: 'triangle', from: freq, start: t + i * 0.075, duration: 0.32, gain: 0.38 });
      tone(ctx, out, { type: 'sine', from: freq * 2, start: t + i * 0.075, duration: 0.2, gain: 0.12 });
    });
  },
  feast_dash: (ctx, out, t) => {
    noise(ctx, out, { filter: 'bandpass', from: 700, to: 2800, q: 0.7, start: t, duration: 0.18, gain: 0.5 });
    tone(ctx, out, { type: 'sine', from: 320, to: 760, start: t, duration: 0.14, gain: 0.22 });
  },
  feast_star: (ctx, out, t) => {
    [NOTE.E6, NOTE.G6, NOTE.C7, NOTE.G6, NOTE.C7].forEach((freq, i) => {
      tone(ctx, out, { type: 'sine', from: freq, start: t + i * 0.055, duration: 0.24, gain: 0.28 });
    });
  },
};
