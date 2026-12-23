import { pointAt, type BuiltTrack } from '@average.dev/christmas-party-shared';

export interface MinimapProjection {
  size: number;
  /** SVG path of the track centreline. */
  path: string;
  /** World (x, z) → SVG pixel coordinates (north-up: -Z is up, +X is right). */
  project(x: number, z: number): readonly [number, number];
  /** Start/finish line position + tangent angle (SVG degrees) for the checkered tick. */
  start: { x: number; y: number; angleDeg: number };
}

/** Fits the whole track into a `size`×`size` square with `padding`. Pure and unit-tested. */
export function createMinimapProjection(track: BuiltTrack, size: number, padding = 16, step = 5): MinimapProjection {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < track.count; i += 1) {
    minX = Math.min(minX, track.x[i]);
    maxX = Math.max(maxX, track.x[i]);
    minZ = Math.min(minZ, track.z[i]);
    maxZ = Math.max(maxZ, track.z[i]);
  }
  const span = Math.max(maxX - minX, maxZ - minZ, 1);
  const scale = (size - padding * 2) / span;
  const offsetX = (size - (maxX - minX) * scale) / 2 - minX * scale;
  const offsetY = (size - (maxZ - minZ) * scale) / 2 - minZ * scale;
  const project = (x: number, z: number): readonly [number, number] => [x * scale + offsetX, z * scale + offsetY];

  const parts: string[] = [];
  for (let i = 0; i < track.count; i += step) {
    const [px, py] = project(track.x[i], track.z[i]);
    parts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  parts.push('Z');

  const s = pointAt(track, 0);
  const [sx, sy] = project(s.x, s.z);
  // Tangent in SVG space; the tick is drawn perpendicular to it.
  const angleDeg = (Math.atan2(s.tz, s.tx) * 180) / Math.PI;
  return { size, path: parts.join(' '), project, start: { x: sx, y: sy, angleDeg } };
}
