import type { DownhillRampShape, DownhillTrackShape } from '../../racing/downhillTrack';
import type { BoostPadConfig, ItemRowConfig } from '../sleighTracks/types';

export type DownhillObstacleKind = 'tree' | 'snow_rock' | 'snowman' | 'slalom_gate';

export interface DownhillObstacleConfig {
  id: string;
  kind: DownhillObstacleKind;
  s: number;
  lateral: number;
  radius: number;
  height: number;
}

export interface DownhillMovingHazardConfig {
  id: string;
  kind: 'sliding_present';
  s: number;
  baseLateral: number;
  amplitude: number;
  speed: number;
  phase: number;
  radius: number;
  height: number;
}

export type DownhillDecorKind = 'tree' | 'house' | 'lamp' | 'candy' | 'fence' | 'present';

export type DownhillDecorPlacement =
  | { kind: 'start_gate'; s: number }
  | { kind: 'finish_arch'; s?: number }
  | {
      kind: DownhillDecorKind;
      zone: readonly [number, number];
      side: 'left' | 'right' | 'both';
      every: number;
      offset: number;
    };

export interface DownhillSlopeDefinition extends DownhillTrackShape {
  id: string;
  name: string;
  theme: 'snowy_peak';
  jumps: readonly DownhillRampShape[];
  obstacles: readonly DownhillObstacleConfig[];
  movingHazards: readonly DownhillMovingHazardConfig[];
  boostPads: readonly BoostPadConfig[];
  itemRows: readonly ItemRowConfig[];
  decor: readonly DownhillDecorPlacement[];
}
