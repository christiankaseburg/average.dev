import { BufferAttribute, BufferGeometry, Color } from 'three';
import { pointAt, type BuiltTrack } from '@average.dev/christmas-party-shared';

export interface ProfilePoint {
  /** Signed offset from the centreline (positive = driver's right). */
  lateral: number;
  y: number;
}

/** Colour (hex) of the quad at track cell `cell`, profile segment `segment`. */
export type RibbonColor = (cell: number, segment: number) => string;

const colorCache = new Map<string, Color>();

function colorOf(hex: string): Color {
  let c = colorCache.get(hex);
  if (!c) {
    c = new Color(hex);
    colorCache.set(hex, c);
  }
  return c;
}

/**
 * Builds a flat-shaded ribbon that follows the track: for every pair of profile points a strip of
 * quads along the (closed) centreline. `stride` = samples per cell (≈ metres).
 */
export function buildRibbon(
  track: BuiltTrack,
  profile: readonly ProfilePoint[],
  colorAt: RibbonColor,
  stride = 2,
): BufferGeometry {
  const cells = Math.max(3, Math.floor(track.count / stride));
  const segments = profile.length - 1;
  const positions = new Float32Array(cells * segments * 6 * 3);
  const colors = new Float32Array(cells * segments * 6 * 3);
  let p = 0;

  const corner = (index: number, point: ProfilePoint, out: number[]): void => {
    out[0] = track.x[index] + -track.tz[index] * point.lateral;
    out[1] = point.y;
    out[2] = track.z[index] + track.tx[index] * point.lateral;
  };

  const a = [0, 0, 0];
  const b = [0, 0, 0];
  const c = [0, 0, 0];
  const d = [0, 0, 0];
  for (let cell = 0; cell < cells; cell += 1) {
    const i0 = cell * stride;
    const i1 = cell === cells - 1 ? 0 : (cell + 1) * stride;
    for (let seg = 0; seg < segments; seg += 1) {
      corner(i0, profile[seg], a);
      corner(i0, profile[seg + 1], b);
      corner(i1, profile[seg + 1], c);
      corner(i1, profile[seg], d);
      const col = colorOf(colorAt(cell, seg));
      for (const v of [a, b, c, a, c, d]) {
        positions[p] = v[0];
        positions[p + 1] = v[1];
        positions[p + 2] = v[2];
        colors[p] = col.r;
        colors[p + 1] = col.g;
        colors[p + 2] = col.b;
        p += 3;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Checkered start/finish strip across the track, centred on arc length `s`. */
export function buildCheckerStrip(
  track: BuiltTrack,
  s: number,
  length = 2,
  columns = 14,
  rows = 2,
  y = 0.05,
): BufferGeometry {
  const width = track.shape.width;
  const quads = columns * rows;
  const positions = new Float32Array(quads * 6 * 3);
  const colors = new Float32Array(quads * 6 * 3);
  let p = 0;
  const light = colorOf('#ffffff');
  const dark = colorOf('#22303f');
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const s0 = s - length / 2 + (row * length) / rows;
      const s1 = s - length / 2 + ((row + 1) * length) / rows;
      const l0 = -width / 2 + (col * width) / columns;
      const l1 = -width / 2 + ((col + 1) * width) / columns;
      const q = [pointAt(track, s0, l0), pointAt(track, s0, l1), pointAt(track, s1, l1), pointAt(track, s1, l0)];
      const color = (row + col) % 2 === 0 ? light : dark;
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions[p] = q[k].x;
        positions[p + 1] = y;
        positions[p + 2] = q[k].z;
        colors[p] = color.r;
        colors[p + 1] = color.g;
        colors[p + 2] = color.b;
        p += 3;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export const ROAD_COLORS = ['#e8f2fa', '#dfecf6'] as const;
export const CURB_COLORS = ['#d7263d', '#fbfdff'] as const;
export const SHOULDER_COLOR = '#cfe2f0';
export const BANK_COLOR = '#ffffff';
export const BANK_SHADE = '#eaf4fb';

export interface TrackProfiles {
  road: ProfilePoint[];
  curbLeft: ProfilePoint[];
  curbRight: ProfilePoint[];
  shoulderLeft: ProfilePoint[];
  shoulderRight: ProfilePoint[];
  bankLeft: ProfilePoint[];
  bankRight: ProfilePoint[];
}

const CURB_WIDTH = 0.9;
const BANK_WIDTH = 3.5;
/** Gap between the physics limit and where the bank rises, so long vehicles do not clip the slope. */
const BANK_GAP = 1.8;

/** Cross-section profiles (lateral/height) for each track surface. */
export function trackProfiles(width: number, shoulder: number): TrackProfiles {
  const half = width / 2;
  const limit = half + shoulder;
  const bank = (sign: 1 | -1): ProfilePoint[] =>
    [
      [limit, 0.0],
      [limit + BANK_GAP, 0.0],
      [limit + BANK_GAP + 0.5, 0.8],
      [limit + BANK_GAP + 1.5, 1.25],
      [limit + BANK_GAP + 2.5, 0.8],
      [limit + BANK_GAP + BANK_WIDTH, 0.0],
    ].map(([l, y]) => ({ lateral: sign * l, y }));
  return {
    road: [
      { lateral: -half, y: 0.03 },
      { lateral: half, y: 0.03 },
    ],
    curbLeft: [
      { lateral: -half - CURB_WIDTH, y: 0.07 },
      { lateral: -half, y: 0.07 },
    ],
    curbRight: [
      { lateral: half, y: 0.07 },
      { lateral: half + CURB_WIDTH, y: 0.07 },
    ],
    shoulderLeft: [
      { lateral: -limit, y: 0.0 },
      { lateral: -half - CURB_WIDTH, y: 0.0 },
    ],
    shoulderRight: [
      { lateral: half + CURB_WIDTH, y: 0.0 },
      { lateral: limit, y: 0.0 },
    ],
    bankLeft: bank(-1),
    bankRight: bank(1),
  };
}
