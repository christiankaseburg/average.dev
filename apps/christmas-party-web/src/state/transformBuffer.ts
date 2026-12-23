import type { FeastPlayerSnapshot, PlayerAnimState, RacerSnapshot } from '@average.dev/christmas-party-shared';

export interface TransformSample {
  /** Local receive time in seconds (performance.now()/1000). */
  t: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  anim: PlayerAnimState | '';
  state: string;
  stateTimer: number;
  kind?: string;
  lastInputSeq: number;
  active: boolean;
  /** Sleigh Race only. */
  racer?: RacerSnapshot;
  /** Feast Square only. */
  feast?: FeastPlayerSnapshot;
}

export interface SampledTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  anim: PlayerAnimState | '';
  state: string;
  stateTimer: number;
  kind?: string;
  lastInputSeq: number;
  active: boolean;
  racer?: RacerSnapshot;
  feast?: FeastPlayerSnapshot;
}

const MAX_SAMPLES = 12;

function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/**
 * Per-object snapshot ring buffers used for render-time interpolation. Lives outside React so
 * per-frame transforms never trigger re-renders.
 */
export class TransformBuffer {
  private readonly buffers = new Map<string, TransformSample[]>();

  push(id: string, sample: TransformSample): void {
    let buf = this.buffers.get(id);
    if (!buf) {
      buf = [];
      this.buffers.set(id, buf);
    }
    buf.push(sample);
    if (buf.length > MAX_SAMPLES) buf.shift();
  }

  remove(id: string): void {
    this.buffers.delete(id);
  }

  clear(): void {
    this.buffers.clear();
  }

  has(id: string): boolean {
    return this.buffers.has(id);
  }

  ids(): string[] {
    return [...this.buffers.keys()];
  }

  /** Calls `fn` with the latest sample of every id that starts with `prefix` (no allocation). */
  forEachPrefix(prefix: string, fn: (id: string, sample: TransformSample) => void): void {
    this.buffers.forEach((buf, id) => {
      if (buf.length > 0 && id.startsWith(prefix)) fn(id, buf[buf.length - 1]);
    });
  }

  /** Latest raw server sample (no interpolation). */
  latest(id: string): TransformSample | null {
    const buf = this.buffers.get(id);
    return buf && buf.length > 0 ? buf[buf.length - 1] : null;
  }

  /** Interpolated state at `renderTime` (seconds, same clock as `t`). */
  sample(id: string, renderTime: number): SampledTransform | null {
    const buf = this.buffers.get(id);
    if (!buf || buf.length === 0) return null;
    const first = buf[0];
    const last = buf[buf.length - 1];
    if (renderTime <= first.t) return { ...first };
    if (renderTime >= last.t) return { ...last };
    for (let i = buf.length - 1; i > 0; i -= 1) {
      const b = buf[i];
      const a = buf[i - 1];
      if (renderTime >= a.t) {
        const span = b.t - a.t || 1;
        const k = (renderTime - a.t) / span;
        return {
          x: a.x + (b.x - a.x) * k,
          y: a.y + (b.y - a.y) * k,
          z: a.z + (b.z - a.z) * k,
          rotY: lerpAngle(a.rotY, b.rotY, k),
          vx: a.vx + (b.vx - a.vx) * k,
          vz: a.vz + (b.vz - a.vz) * k,
          anim: b.anim,
          state: b.state,
          stateTimer: b.stateTimer,
          kind: b.kind,
          lastInputSeq: b.lastInputSeq,
          active: b.active,
          racer: b.racer,
          feast: b.feast,
        };
      }
    }
    return { ...last };
  }
}

/** How far behind the newest server snapshot remote objects are rendered (seconds). */
export const INTERPOLATION_DELAY = 0.1;
