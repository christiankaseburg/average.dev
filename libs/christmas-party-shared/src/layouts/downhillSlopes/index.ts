import { createCylinder, type Collider } from '../../physics/colliders';
import { pointAtDownhill, type BuiltDownhillTrack } from '../../racing/downhillTrack';
import { SNOWY_PEAK } from './snowyPeak';
import type { DownhillMovingHazardConfig, DownhillSlopeDefinition } from './types';

export * from './types';
export { SNOWY_PEAK } from './snowyPeak';

export const DOWNHILL_SLOPES: Readonly<Record<string, DownhillSlopeDefinition>> = {
  snowy_peak: SNOWY_PEAK,
};

export const DEFAULT_DOWNHILL_SLOPE_ID = 'snowy_peak';

export function getDownhillSlope(id: string): DownhillSlopeDefinition {
  return DOWNHILL_SLOPES[id] ?? DOWNHILL_SLOPES[DEFAULT_DOWNHILL_SLOPE_ID];
}

export interface DownhillSpawn {
  x: number;
  y: number;
  z: number;
  faceY: number;
}

/** Staggered 2-wide starting grid near the summit facing downhill. */
export function downhillGridSpawns(track: BuiltDownhillTrack, count: number): DownhillSpawn[] {
  const spawns: DownhillSpawn[] = [];
  for (let i = 0; i < Math.max(count, 4); i += 1) {
    const row = Math.floor(i / 2);
    const lateral = i % 2 === 0 ? -2.8 : 2.8;
    const p = pointAtDownhill(track, 10 - row * 4, lateral);
    spawns.push({ x: p.x, y: p.y, z: p.z, faceY: p.heading });
  }
  return spawns;
}

export interface DownhillItemBoxSpawn {
  id: string;
  x: number;
  y: number;
  z: number;
}

export function downhillItemBoxes(
  def: DownhillSlopeDefinition,
  track: BuiltDownhillTrack
): DownhillItemBoxSpawn[] {
  const out: DownhillItemBoxSpawn[] = [];
  def.itemRows.forEach((row, r) => {
    for (let i = 0; i < row.count; i += 1) {
      const gap = (def.width * 0.68) / Math.max(1, row.count - 1);
      const p = pointAtDownhill(track, row.s, (i - (row.count - 1) / 2) * gap);
      out.push({ id: `box_${r}_${i}`, x: p.x, y: p.y, z: p.z });
    }
  });
  return out;
}

export interface DownhillBoostPad {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
}

export function downhillBoostPads(
  def: DownhillSlopeDefinition,
  track: BuiltDownhillTrack
): DownhillBoostPad[] {
  return def.boostPads.map((pad, i) => {
    const p = pointAtDownhill(track, pad.s, pad.lateral);
    return { id: `pad_${i}`, x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch };
  });
}

export function downhillMovingHazardPos(
  track: BuiltDownhillTrack,
  cfg: DownhillMovingHazardConfig,
  t: number
): { x: number; y: number; z: number; heading: number; lateral: number } {
  const lateral = cfg.baseLateral + Math.sin(cfg.phase + cfg.speed * t) * cfg.amplitude;
  const p = pointAtDownhill(track, cfg.s, lateral);
  return { x: p.x, y: p.y, z: p.z, heading: p.heading, lateral };
}

/** Static cylinder colliders along the slope (minY/maxY follow terrain elevation so jumps clear low hazards). */
export function createDownhillColliders(
  def: DownhillSlopeDefinition,
  track: BuiltDownhillTrack
): Collider[] {
  const out: Collider[] = [];
  for (const o of def.obstacles) {
    const p = pointAtDownhill(track, o.s, o.lateral);
    out.push(createCylinder(o.id, p.x, p.z, o.radius, p.y - 1.5, p.y + o.height));
  }
  return out;
}
