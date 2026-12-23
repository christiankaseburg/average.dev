export interface TrackPolyline {
  count: number;
  length: number;
  step: number;
  /** Optional finish arc length for open courses (defaults to the end of the track). */
  finishS?: number;
  x: Float64Array;
  z: Float64Array;
  tx: Float64Array;
  tz: Float64Array;
}

export interface MinimapMarker {
  x: number;
  y: number;
  angleDeg: number;
}

export interface MinimapProjection {
  size: number;
  /** SVG path of the track centreline. */
  path: string;
  /** World (x, z) → SVG pixel coordinates (north-up: -Z is up, +X is right). */
  project(x: number, z: number): readonly [number, number];
  /** Start line position + tangent angle (SVG degrees). */
  start: MinimapMarker;
  /** Finish line position + tangent angle (only set for open point-to-point courses). */
  finish: MinimapMarker | null;
}

/**
 * Fits any closed-loop or open point-to-point track into a `size`×`size` square with `padding`.
 * Pure and unit-tested.
 */
export function createMinimapProjection(
  track: TrackPolyline,
  size: number,
  padding = 16,
  step = 5,
  closed = true
): MinimapProjection {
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
  const project = (x: number, z: number): readonly [number, number] => [
    x * scale + offsetX,
    z * scale + offsetY,
  ];

  const parts: string[] = [];
  for (let i = 0; i < track.count; i += step) {
    const [px, py] = project(track.x[i], track.z[i]);
    parts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  if (!closed && (track.count - 1) % step !== 0) {
    const last = track.count - 1;
    const [px, py] = project(track.x[last], track.z[last]);
    parts.push(`L${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  if (closed) parts.push('Z');

  const markerAt = (index: number): MinimapMarker => {
    const [mx, my] = project(track.x[index], track.z[index]);
    const angleDeg = (Math.atan2(track.tz[index], track.tx[index]) * 180) / Math.PI;
    return { x: mx, y: my, angleDeg };
  };

  const finishIndex =
    track.finishS !== undefined
      ? Math.min(track.count - 1, Math.max(0, Math.round(track.finishS / track.step)))
      : track.count - 1;

  return {
    size,
    path: parts.join(' '),
    project,
    start: markerAt(0),
    finish: closed ? null : markerAt(finishIndex),
  };
}
