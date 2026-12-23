import {
  pointAt,
  type BuiltTrack,
  type DecorKind,
  type SleighTrackDefinition,
} from '@average.dev/christmas-party-shared';
import { seededRandom, type PropTransform } from '../shared/StaticProps';

/** Logical asset key for each decor kind. */
export const DECOR_ASSET: Readonly<Record<DecorKind, string>> = {
  tree: 'christmas_tree',
  house: 'gingerbread_house',
  lamp: 'lamp_post',
  candy: 'candy_cane',
  fence: 'candy_fence',
  present: 'present_stack',
};

export interface LandmarkPlacement {
  x: number;
  z: number;
  rotY: number;
}

export interface LakePlacement extends LandmarkPlacement {
  radiusX: number;
  radiusZ: number;
}

export interface DecorLayout {
  /** Transforms grouped by asset key (rendered with one instanced draw per part). */
  props: Record<string, PropTransform[]>;
  gate: LandmarkPlacement | null;
  lake: LakePlacement | null;
}

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sidesOf(side: 'left' | 'right' | 'both'): number[] {
  if (side === 'left') return [-1];
  if (side === 'right') return [1];
  return [-1, 1];
}

/** Rotation that makes a +Z-facing model look toward the road from `sign` side of the track. */
function facingRoad(tx: number, tz: number, sign: number): number {
  // Right normal is (-tz, tx); looking at the road from the right side means looking along -normal.
  const nx = -tz * sign;
  const nz = tx * sign;
  return Math.atan2(-nx, -nz);
}

/**
 * Deterministic scenery layout from the track definition (identical for every player). Pure
 * function so it can be unit-tested without rendering.
 */
export function layoutDecor(def: SleighTrackDefinition, track: BuiltTrack): DecorLayout {
  const random = seededRandom(hashString(def.id));
  const layout: DecorLayout = { props: {}, gate: null, lake: null };

  for (const placement of def.decor) {
    if (placement.kind === 'gate') {
      const p = pointAt(track, placement.s, placement.lateral);
      layout.gate = { x: p.x, z: p.z, rotY: p.heading };
      continue;
    }
    if (placement.kind === 'lake') {
      const p = pointAt(track, placement.s, placement.side * placement.offset);
      layout.lake = { x: p.x, z: p.z, rotY: p.heading, radiusX: 22, radiusZ: 13 };
      continue;
    }
    const key = DECOR_ASSET[placement.kind];
    const list = layout.props[key] ?? (layout.props[key] = []);
    for (let s = placement.zone[0]; s <= placement.zone[1]; s += placement.every) {
      for (const sign of sidesOf(placement.side)) {
        const jitterS = (random() - 0.5) * Math.min(3, placement.every * 0.5);
        const jitterL = (random() - 0.5) * (placement.kind === 'fence' ? 0 : 2.4);
        const p = pointAt(track, s + jitterS, sign * (placement.offset + jitterL));
        let rotY = random() * Math.PI * 2;
        let scale = 1;
        if (placement.kind === 'house' || placement.kind === 'lamp') {
          rotY = facingRoad(p.tx, p.tz, sign);
          scale = placement.kind === 'house' ? 1 + random() * 0.2 : 1;
        } else if (placement.kind === 'fence') {
          rotY = p.heading + Math.PI / 2;
        } else if (placement.kind === 'tree') {
          scale = 0.9 + random() * 0.45;
        } else {
          scale = 0.9 + random() * 0.3;
        }
        list.push({ x: p.x, y: 0, z: p.z, rotY, scale });
      }
    }
  }
  return layout;
}
