import { createBox, createCylinder, type Collider } from '../../physics/colliders';
import { pointAt, type BuiltTrack } from '../../racing/track';
import { SNOWY_VILLAGE } from './snowyVillage';
import type { SleighTrackDefinition } from './types';

export * from './types';
export { SNOWY_VILLAGE } from './snowyVillage';

/** Add a new map here (one definition file + one line). */
export const SLEIGH_TRACKS: Readonly<Record<string, SleighTrackDefinition>> = {
  snowy_village: SNOWY_VILLAGE,
};

export const DEFAULT_SLEIGH_TRACK_ID = 'snowy_village';

export function getSleighTrack(id: string): SleighTrackDefinition {
  return SLEIGH_TRACKS[id] ?? SLEIGH_TRACKS[DEFAULT_SLEIGH_TRACK_ID];
}

export interface SleighSpawn {
  x: number;
  y: number;
  z: number;
  faceY: number;
}

/** Staggered 2-wide grid behind the start line (slot 0 = pole position). */
export function sleighGridSpawns(track: BuiltTrack, count: number): SleighSpawn[] {
  const spawns: SleighSpawn[] = [];
  for (let i = 0; i < Math.max(count, 4); i += 1) {
    const row = Math.floor(i / 2);
    const lateral = i % 2 === 0 ? -2.6 : 2.6;
    const p = pointAt(track, track.length - 5 - row * 5 - (i % 2) * 2.5, lateral);
    spawns.push({ x: p.x, y: 0, z: p.z, faceY: p.heading });
  }
  return spawns;
}

export interface SleighItemBoxSpawn {
  id: string;
  x: number;
  z: number;
}

export function sleighItemBoxes(def: SleighTrackDefinition, track: BuiltTrack): SleighItemBoxSpawn[] {
  const out: SleighItemBoxSpawn[] = [];
  def.itemRows.forEach((row, r) => {
    for (let i = 0; i < row.count; i += 1) {
      const gap = (def.width * 0.7) / Math.max(1, row.count - 1);
      const p = pointAt(track, row.s, (i - (row.count - 1) / 2) * gap);
      out.push({ id: `box_${r}_${i}`, x: p.x, z: p.z });
    }
  });
  return out;
}

export interface SleighBoostPad {
  id: string;
  x: number;
  z: number;
  heading: number;
}

export function sleighBoostPads(def: SleighTrackDefinition, track: BuiltTrack): SleighBoostPad[] {
  return def.boostPads.map((pad, i) => {
    const p = pointAt(track, pad.s, pad.lateral);
    return { id: `pad_${i}`, x: p.x, z: p.z, heading: p.heading };
  });
}

/** Colliders: one big ground slab (for shadows/ground height) + obstacle cylinders. */
export function createSleighColliders(def: SleighTrackDefinition, track: BuiltTrack): Collider[] {
  const out: Collider[] = [createBox('ground', 0, -0.5, 0, 1000, 1, 1000)];
  for (const o of def.obstacles) {
    const p = pointAt(track, o.s, o.lateral);
    out.push(createCylinder(o.id, p.x, p.z, o.radius, 0, 1.8));
  }
  return out;
}
