/** Pure open-path 3D downhill track math (no three.js). Maps are data: see `layouts/downhillSlopes`. */
export interface DownhillTrackShape {
  /** Open list of centreline control points [x, y, z] from summit (start) to base (past finish). */
  controlPoints: readonly (readonly [number, number, number])[];
  /** Drivable width in metres. */
  width: number;
  /** Deep-snow (offroad) shoulder on each side before the snowbank wall. */
  shoulder: number;
  /** Metres after the finish line before the end-of-course wall. */
  finishMargin: number;
}

export interface DownhillRampShape {
  id: string;
  /** Arc length `s` of the takeoff lip (ramp rises over [s - length, s]). */
  s: number;
  /** Lateral offset of the ramp centre from the track centreline. */
  lateral: number;
  /** Ramp width (m). */
  width: number;
  /** Horizontal length (m). */
  length: number;
  /** Lip height above the base slope (m). */
  height: number;
  /** Upward launch speed (m/s) when exiting the lip. */
  launchVy: number;
  /** Speed multiplier granted by the ramp launch boost. */
  boostPower: number;
}

export interface BuiltDownhillTrack {
  shape: DownhillTrackShape;
  count: number;
  /** Total horizontal centreline length (m). */
  length: number;
  /** Arc length where the finish line sits (length - finishMargin). */
  finishS: number;
  /** Sample spacing (≈ 1 m). */
  step: number;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  /** Cumulative horizontal arc length at each sample. */
  s: Float64Array;
  /** Horizontal unit tangent (direction of travel). */
  tx: Float64Array;
  tz: Float64Array;
  /** Slope grade dy/ds (negative when going downhill). */
  slope: Float64Array;
}

export interface DownhillProjection {
  index: number;
  /** Clamped distance along the centreline, 0..length. */
  s: number;
  /** Signed offset from the centreline: positive = driver's right. */
  lateral: number;
  /** Horizontal distance from the centreline point. */
  dist: number;
  /** Base terrain elevation at this point. */
  y: number;
}

export interface DownhillPoint {
  x: number;
  y: number;
  z: number;
  /** Heading (faceY convention: forward = (sin, cos)). */
  heading: number;
  /** Slope angle in radians (negative when descending). */
  pitch: number;
  tx: number;
  tz: number;
}

export interface DownhillSurfaceSample {
  groundY: number;
  slopeY: number;
  onRamp: boolean;
  ramp: DownhillRampShape | null;
  proj: DownhillProjection;
}

const SAMPLES_PER_METRE = 1;

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function clampIndex(i: number, max: number): number {
  if (i < 0) return 0;
  if (i > max) return max;
  return i;
}

export function clampDownhillS(s: number, length: number): number {
  if (s < 0) return 0;
  if (s > length) return length;
  return s;
}

/** Builds a uniformly sampled open 3D polyline from control points (no wraparound). */
export function buildDownhillTrack(shape: DownhillTrackShape): BuiltDownhillTrack {
  const pts = shape.controlPoints;
  const n = pts.length;
  const last = n - 1;
  const dense: [number, number, number][] = [];
  const perSegment = 48;

  for (let i = 0; i < last; i += 1) {
    const p0 = pts[clampIndex(i - 1, last)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[clampIndex(i + 2, last)];
    for (let k = 0; k < perSegment; k += 1) {
      const t = k / perSegment;
      dense.push([
        catmull(p0[0], p1[0], p2[0], p3[0], t),
        catmull(p0[1], p1[1], p2[1], p3[1], t),
        catmull(p0[2], p1[2], p2[2], p3[2], t),
      ]);
    }
  }
  dense.push([pts[last][0], pts[last][1], pts[last][2]]);

  const cum: number[] = [0];
  for (let i = 1; i < dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
  const total = cum[cum.length - 1];
  const count = Math.max(8, Math.round(total * SAMPLES_PER_METRE) + 1);
  const step = total / (count - 1);

  const x = new Float64Array(count);
  const y = new Float64Array(count);
  const z = new Float64Array(count);
  const s = new Float64Array(count);

  let seg = 0;
  for (let i = 0; i < count; i += 1) {
    const target = i * step;
    while (seg < dense.length - 2 && cum[seg + 1] < target) seg += 1;
    const span = cum[seg + 1] - cum[seg] || 1;
    const k = Math.max(0, Math.min(1, (target - cum[seg]) / span));
    const a = dense[seg];
    const b = dense[seg + 1];
    x[i] = a[0] + (b[0] - a[0]) * k;
    y[i] = a[1] + (b[1] - a[1]) * k;
    z[i] = a[2] + (b[2] - a[2]) * k;
    s[i] = target;
  }

  const tx = new Float64Array(count);
  const tz = new Float64Array(count);
  const slope = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = clampIndex(i - 1, count - 1);
    const b = clampIndex(i + 1, count - 1);
    const dx = x[b] - x[a];
    const dz = z[b] - z[a];
    const ds = Math.max(1e-4, s[b] - s[a]);
    const len = Math.hypot(dx, dz) || 1;
    tx[i] = dx / len;
    tz[i] = dz / len;
    slope[i] = (y[b] - y[a]) / ds;
  }

  const finishS = Math.max(10, total - shape.finishMargin);
  return { shape, count, length: total, finishS, step, x, y, z, s, tx, tz, slope };
}

/** Projects a point onto the open downhill centreline (clamped, no modulo wrap). */
export function projectOnDownhill(
  track: BuiltDownhillTrack,
  px: number,
  pz: number,
  hint = -1,
  window = 18
): DownhillProjection {
  let best = 0;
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
    const start = clampIndex(hint - window, track.count - 1);
    const end = clampIndex(hint + window, track.count - 1);
    for (let i = start; i <= end; i += 1) consider(i);
  }
  const dx = px - track.x[best];
  const dz = pz - track.z[best];
  const along = dx * track.tx[best] + dz * track.tz[best];
  // right normal = (-tz, tx)
  const lateral = dx * -track.tz[best] + dz * track.tx[best];
  const s = clampDownhillS(track.s[best] + along, track.length);
  const f = s / track.step;
  const i0 = clampIndex(Math.floor(f), track.count - 1);
  const i1 = clampIndex(i0 + 1, track.count - 1);
  const k = f - Math.floor(f);
  const baseY = track.y[i0] + (track.y[i1] - track.y[i0]) * k;
  return { index: best, s, lateral, dist: Math.sqrt(bestD), y: baseY };
}

/** World point at clamped arc length `s` and signed `lateral` offset. */
export function pointAtDownhill(
  track: BuiltDownhillTrack,
  s: number,
  lateral = 0
): DownhillPoint {
  const clamped = clampDownhillS(s, track.length);
  const f = clamped / track.step;
  const i = clampIndex(Math.floor(f), track.count - 1);
  const j = clampIndex(i + 1, track.count - 1);
  const k = f - Math.floor(f);
  const cx = track.x[i] + (track.x[j] - track.x[i]) * k;
  const cy = track.y[i] + (track.y[j] - track.y[i]) * k;
  const cz = track.z[i] + (track.z[j] - track.z[i]) * k;
  let tx = track.tx[i] + (track.tx[j] - track.tx[i]) * k;
  let tz = track.tz[i] + (track.tz[j] - track.tz[i]) * k;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  const slopeVal = track.slope[i] + (track.slope[j] - track.slope[i]) * k;
  return {
    x: cx + -tz * lateral,
    y: cy,
    z: cz + tx * lateral,
    heading: Math.atan2(tx, tz),
    pitch: Math.atan(slopeVal),
    tx,
    tz,
  };
}

export function downhillHeadingAt(track: BuiltDownhillTrack, s: number): number {
  return pointAtDownhill(track, s).heading;
}

/** Height of a ramp above the base slope at `(s, lateral)` (0 when outside the ramp footprint). */
export function rampHeightAt(ramp: DownhillRampShape, s: number, lateral: number): number {
  const halfW = ramp.width / 2;
  if (Math.abs(lateral - ramp.lateral) > halfW) return 0;
  const startS = ramp.s - ramp.length;
  if (s < startS || s > ramp.s) return 0;
  const t = Math.max(0, Math.min(1, (s - startS) / Math.max(1e-4, ramp.length)));
  // Smooth slight concave ski-jump kick up to full height at the lip.
  return ramp.height * (0.35 * t + 0.65 * t * t);
}

/** Returns the slope + ramp elevation directly under `(x, z)` and which ramp (if any) is beneath. */
export function surfaceHeightAt(
  track: BuiltDownhillTrack,
  ramps: readonly DownhillRampShape[],
  x: number,
  z: number,
  hint = -1
): DownhillSurfaceSample {
  const proj = projectOnDownhill(track, x, z, hint);
  let bestAdd = 0;
  let hitRamp: DownhillRampShape | null = null;
  for (const ramp of ramps) {
    const add = rampHeightAt(ramp, proj.s, proj.lateral);
    if (add > bestAdd) {
      bestAdd = add;
      hitRamp = ramp;
    }
  }
  return {
    groundY: proj.y + bestAdd,
    slopeY: proj.y,
    onRamp: hitRamp !== null,
    ramp: hitRamp,
    proj,
  };
}
