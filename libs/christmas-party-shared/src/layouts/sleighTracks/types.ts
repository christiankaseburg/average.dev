import type { TrackShape } from '../../racing/track';

export type DecorKind = 'tree' | 'house' | 'lamp' | 'candy' | 'fence' | 'present';

/** Decor placed along the track by arc length. `gate` and `lake` are single landmarks. */
export type TrackDecorPlacement =
  | { kind: 'gate'; s: number; lateral: number }
  | { kind: 'lake'; s: number; side: -1 | 1; offset: number }
  | { kind: DecorKind; zone: readonly [number, number]; side: 'left' | 'right' | 'both'; every: number; offset: number };

export interface ItemRowConfig {
  s: number;
  count: number;
}

export interface BoostPadConfig {
  s: number;
  lateral: number;
}

export interface TrackObstacleConfig {
  id: string;
  s: number;
  lateral: number;
  radius: number;
}

/** A sleigh track is pure data: add a map by adding a definition + one registry line. */
export interface SleighTrackDefinition extends TrackShape {
  id: string;
  name: string;
  /** Client picks palette/environment from this. */
  theme: 'snowy_village';
  itemRows: readonly ItemRowConfig[];
  boostPads: readonly BoostPadConfig[];
  obstacles: readonly TrackObstacleConfig[];
  decor: readonly TrackDecorPlacement[];
}
