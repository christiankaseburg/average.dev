import { BufferAttribute, BufferGeometry, Color } from 'three';
import { pointAtDownhill, type BuiltDownhillTrack } from '@average.dev/christmas-party-shared';
import type { ProfilePoint, RibbonColor } from '../sleigh-race/trackGeometry';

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
 * Builds an open 3D flat-shaded ribbon following the descending slope elevation `track.y[i]`.
 * No wraparound between the last and first vertex.
 */
export function buildDownhillRibbon(
  track: BuiltDownhillTrack,
  profile: readonly ProfilePoint[],
  colorAt: RibbonColor,
  stride = 2
): BufferGeometry {
  const indices: number[] = [];
  for (let i = 0; i < track.count; i += stride) indices.push(i);
  if (indices[indices.length - 1] !== track.count - 1) indices.push(track.count - 1);

  const cells = Math.max(1, indices.length - 1);
  const segments = profile.length - 1;
  const positions = new Float32Array(cells * segments * 6 * 3);
  const colors = new Float32Array(cells * segments * 6 * 3);
  let p = 0;

  const corner = (index: number, point: ProfilePoint, out: number[]): void => {
    out[0] = track.x[index] + -track.tz[index] * point.lateral;
    out[1] = track.y[index] + point.y;
    out[2] = track.z[index] + track.tx[index] * point.lateral;
  };

  const a = [0, 0, 0];
  const b = [0, 0, 0];
  const c = [0, 0, 0];
  const d = [0, 0, 0];
  for (let cell = 0; cell < cells; cell += 1) {
    const i0 = indices[cell];
    const i1 = indices[cell + 1];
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

/** Checkered strip conformed to the downhill slope elevation at arc length `s`. */
export function buildDownhillCheckerStrip(
  track: BuiltDownhillTrack,
  s: number,
  length = 2.4,
  columns = 16,
  rows = 2,
  yOffset = 0.08
): BufferGeometry {
  const width = track.shape.width;
  const positions = new Float32Array(columns * rows * 6 * 3);
  const colors = new Float32Array(columns * rows * 6 * 3);
  let p = 0;
  const light = colorOf('#ffffff');
  const dark = colorOf('#22303f');
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const s0 = s - length / 2 + (row * length) / rows;
      const s1 = s - length / 2 + ((row + 1) * length) / rows;
      const l0 = -width / 2 + (col * width) / columns;
      const l1 = -width / 2 + ((col + 1) * width) / columns;
      const q = [
        pointAtDownhill(track, s0, l0),
        pointAtDownhill(track, s0, l1),
        pointAtDownhill(track, s1, l1),
        pointAtDownhill(track, s1, l0),
      ];
      const color = (row + col) % 2 === 0 ? light : dark;
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions[p] = q[k].x;
        positions[p + 1] = q[k].y + yOffset;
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

export interface DownhillProfiles {
  road: ProfilePoint[];
  curbLeft: ProfilePoint[];
  curbRight: ProfilePoint[];
  shoulderLeft: ProfilePoint[];
  shoulderRight: ProfilePoint[];
  bankLeft: ProfilePoint[];
  bankRight: ProfilePoint[];
  mountainLeft: ProfilePoint[];
  mountainRight: ProfilePoint[];
}

export function downhillProfiles(width: number, shoulder: number): DownhillProfiles {
  const half = width / 2;
  const limit = half + shoulder;
  const bank = (sign: 1 | -1): ProfilePoint[] =>
    [
      [limit, 0.0],
      [limit + 1.0, 0.0],
      [limit + 1.8, 1.1],
      [limit + 3.2, 1.85],
      [limit + 5.5, 0.9],
      [limit + 10.0, -0.3],
    ].map(([l, y]) => ({ lateral: sign * l, y }));
  const skirt = (sign: 1 | -1): ProfilePoint[] =>
    [
      [limit + 9.5, -0.3],
      [limit + 38.0, -5.0],
      [limit + 90.0, -18.0],
    ].map(([l, y]) => ({ lateral: sign * l, y }));
  return {
    road: [
      { lateral: -half, y: 0.04 },
      { lateral: half, y: 0.04 },
    ],
    curbLeft: [
      { lateral: -half - 0.9, y: 0.08 },
      { lateral: -half, y: 0.08 },
    ],
    curbRight: [
      { lateral: half, y: 0.08 },
      { lateral: half + 0.9, y: 0.08 },
    ],
    shoulderLeft: [
      { lateral: -limit, y: 0.0 },
      { lateral: -half - 0.9, y: 0.0 },
    ],
    shoulderRight: [
      { lateral: half + 0.9, y: 0.0 },
      { lateral: limit, y: 0.0 },
    ],
    bankLeft: bank(-1),
    bankRight: bank(1),
    mountainLeft: skirt(-1),
    mountainRight: skirt(1),
  };
}
