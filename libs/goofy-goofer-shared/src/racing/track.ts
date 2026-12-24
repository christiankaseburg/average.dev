/** Pure closed-loop track math (no three.js). Maps are data: see `layouts/sleighTracks`. */
export interface TrackShape {
  /** Closed loop of centreline control points (x, z). The first point is the start line. */
  controlPoints: readonly (readonly [number, number])[];
  /** Drivable width in metres. */
  width: number;
  /** Deep-snow (offroad) shoulder on each side before the snowbank. */
  shoulder: number;
  laps: number;
  sectors: number;
}

export interface BuiltTrack {
  shape: TrackShape;
  count: number;
  /** Total centreline length. */
  length: number;
  /** Sample spacing (≈ 1 m). */
  step: number;
  x: Float64Array;
  z: Float64Array;
  /** Cumulative arc length at each sample. */
  s: Float64Array;
  /** Unit tangent (direction of travel). */
  tx: Float64Array;
  tz: Float64Array;
}

export interface TrackProjection {
  index: number;
  /** Distance along the centreline, 0..length. */
  s: number;
  /** Signed offset from the centreline: positive = driver's right. */
  lateral: number;
  /** Distance from the centreline point. */
  dist: number;
}

const SAMPLES_PER_METRE = 1;

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function mod(value: number, n: number): number {
  return ((value % n) + n) % n;
}

export function buildTrack(shape: TrackShape): BuiltTrack {
  const pts = shape.controlPoints;
  const n = pts.length;
  const dense: [number, number][] = [];
  // Oversample the spline, then resample at uniform arc length.
  const perSegment = 64;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[mod(i - 1, n)];
    const p1 = pts[i];
    const p2 = pts[mod(i + 1, n)];
    const p3 = pts[mod(i + 2, n)];
    for (let k = 0; k < perSegment; k += 1) {
      const t = k / perSegment;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  const cum: number[] = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const count = Math.max(8, Math.round(total * SAMPLES_PER_METRE));
  const step = total / count;
  const x = new Float64Array(count);
  const z = new Float64Array(count);
  const s = new Float64Array(count);
  let seg = 0;
  for (let i = 0; i < count; i += 1) {
    const target = i * step;
    while (seg < dense.length - 1 && cum[seg + 1] < target) seg += 1;
    const span = cum[seg + 1] - cum[seg] || 1;
    const k = (target - cum[seg]) / span;
    const a = dense[seg];
    const b = dense[(seg + 1) % dense.length];
    x[i] = a[0] + (b[0] - a[0]) * k;
    z[i] = a[1] + (b[1] - a[1]) * k;
    s[i] = target;
  }
  const tx = new Float64Array(count);
  const tz = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = mod(i - 1, count);
    const b = mod(i + 1, count);
    const dx = x[b] - x[a];
    const dz = z[b] - z[a];
    const len = Math.hypot(dx, dz) || 1;
    tx[i] = dx / len;
    tz[i] = dz / len;
  }
  return { shape, count, length: total, step, x, z, s, tx, tz };
}

/**
 * Projects a point onto the track. With a `hint` index only a window around it is searched
 * (cheap, and robust where the loop passes close to itself); without one the whole loop is.
 */
export function projectOnTrack(track: BuiltTrack, px: number, pz: number, hint = -1, window = 14): TrackProjection {
  let best = -1;
  let bestD = Infinity;
  const consider = (i: number): void => {
    const dx = px - track.x[i];
    const dz = pz - track.z[i];
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hint < 0) {
    for (let i = 0; i < track.count; i += 1) consider(i);
  } else {
    for (let o = -window; o <= window; o += 1) consider(mod(hint + o, track.count));
  }
  const dx = px - track.x[best];
  const dz = pz - track.z[best];
  const along = dx * track.tx[best] + dz * track.tz[best];
  // right normal = (-tz, tx)
  const lateral = dx * -track.tz[best] + dz * track.tx[best];
  const s = mod(track.s[best] + along, track.length);
  return { index: best, s, lateral, dist: Math.sqrt(bestD) };
}

export interface TrackPoint {
  x: number;
  z: number;
  /** Heading (faceY convention: forward = (sin, cos)). */
  heading: number;
  tx: number;
  tz: number;
}

/** World point at arc length `s` and signed `lateral` offset. */
export function pointAt(track: BuiltTrack, s: number, lateral = 0): TrackPoint {
  const f = mod(s, track.length) / track.step;
  const i = Math.floor(f) % track.count;
  const j = (i + 1) % track.count;
  const k = f - Math.floor(f);
  const cx = track.x[i] + (track.x[j] - track.x[i]) * k;
  const cz = track.z[i] + (track.z[j] - track.z[i]) * k;
  let tx = track.tx[i] + (track.tx[j] - track.tx[i]) * k;
  let tz = track.tz[i] + (track.tz[j] - track.tz[i]) * k;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  return { x: cx + -tz * lateral, z: cz + tx * lateral, heading: Math.atan2(tx, tz), tx, tz };
}

export function headingAt(track: BuiltTrack, s: number): number {
  return pointAt(track, s).heading;
}

/** Shortest signed angle difference b - a in (-π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export function sectorOf(track: BuiltTrack, s: number): number {
  return Math.min(track.shape.sectors - 1, Math.floor((mod(s, track.length) / track.length) * track.shape.sectors));
}
