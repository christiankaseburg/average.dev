import type { DownhillSlopeDefinition } from './types';

/**
 * Snowy Peak Descent: an open ~480 m winding alpine downhill run dropping from y = 62 m
 * down to the festive finish arch at y = 0 m. Landing zones after every ramp lip are kept clear
 * of static obstacles for at least 18 m.
 */
export const SNOWY_PEAK: DownhillSlopeDefinition = {
  id: 'snowy_peak',
  name: 'Snowy Peak Descent',
  theme: 'snowy_peak',
  controlPoints: [
    [0, 62, 0],
    [0, 56, -48],
    [14, 49, -98],
    [28, 42, -148],
    [10, 35, -198],
    [-18, 28, -248],
    [-26, 21, -298],
    [-6, 14, -348],
    [18, 7, -398],
    [16, 2, -445],
    [14, 0, -480],
  ],
  width: 16,
  shoulder: 4,
  finishMargin: 22,
  jumps: [
    { id: 'ramp_1', s: 82, lateral: 0, width: 5.5, length: 7.0, height: 1.8, launchVy: 11.8, boostPower: 1.28 },
    { id: 'ramp_2', s: 166, lateral: -3.2, width: 5.5, length: 7.0, height: 1.8, launchVy: 12.2, boostPower: 1.3 },
    { id: 'ramp_3', s: 250, lateral: 3.0, width: 5.5, length: 7.0, height: 1.8, launchVy: 12.8, boostPower: 1.32 },
    { id: 'ramp_4', s: 332, lateral: 0, width: 5.5, length: 7.0, height: 1.8, launchVy: 12.0, boostPower: 1.3 },
    { id: 'ramp_5', s: 406, lateral: -2.5, width: 5.5, length: 7.0, height: 1.8, launchVy: 13.4, boostPower: 1.35 },
  ],
  obstacles: [
    { id: 'obs_1', kind: 'slalom_gate', s: 48, lateral: -4.6, radius: 0.75, height: 2.0 },
    { id: 'obs_2', kind: 'slalom_gate', s: 58, lateral: 4.8, radius: 0.75, height: 2.0 },
    { id: 'obs_3', kind: 'snow_rock', s: 116, lateral: 3.8, radius: 1.15, height: 1.5 },
    { id: 'obs_4', kind: 'snowman', s: 124, lateral: -4.2, radius: 0.95, height: 1.9 },
    { id: 'obs_5', kind: 'tree', s: 142, lateral: 5.2, radius: 1.0, height: 3.8 },
    { id: 'obs_6', kind: 'slalom_gate', s: 150, lateral: 1.8, radius: 0.75, height: 2.0 },
    { id: 'obs_7', kind: 'snow_rock', s: 198, lateral: -4.0, radius: 1.15, height: 1.5 },
    { id: 'obs_8', kind: 'tree', s: 212, lateral: 4.8, radius: 1.0, height: 3.8 },
    { id: 'obs_9', kind: 'snowman', s: 226, lateral: -2.8, radius: 0.95, height: 1.9 },
    { id: 'obs_10', kind: 'slalom_gate', s: 282, lateral: 4.4, radius: 0.75, height: 2.0 },
    { id: 'obs_11', kind: 'snow_rock', s: 294, lateral: -3.8, radius: 1.15, height: 1.5 },
    { id: 'obs_12', kind: 'snowman', s: 308, lateral: 2.4, radius: 0.95, height: 1.9 },
    { id: 'obs_13', kind: 'tree', s: 364, lateral: -5.0, radius: 1.0, height: 3.8 },
    { id: 'obs_14', kind: 'snow_rock', s: 374, lateral: 4.0, radius: 1.15, height: 1.5 },
    { id: 'obs_15', kind: 'slalom_gate', s: 386, lateral: 0.6, radius: 0.75, height: 2.0 },
    { id: 'obs_16', kind: 'snowman', s: 438, lateral: 4.6, radius: 0.95, height: 1.9 },
  ],
  movingHazards: [
    { id: 'haz_1', kind: 'sliding_present', s: 132, baseLateral: 0, amplitude: 4.5, speed: 1.5, phase: 0, radius: 1.25, height: 1.0 },
    { id: 'haz_2', kind: 'sliding_present', s: 218, baseLateral: 0, amplitude: 4.8, speed: 1.8, phase: 1.6, radius: 1.25, height: 1.0 },
    { id: 'haz_3', kind: 'sliding_present', s: 302, baseLateral: 0, amplitude: 4.6, speed: 1.7, phase: 3.1, radius: 1.25, height: 1.0 },
    { id: 'haz_4', kind: 'sliding_present', s: 378, baseLateral: 0, amplitude: 5.0, speed: 2.0, phase: 0.8, radius: 1.25, height: 1.0 },
  ],
  boostPads: [
    { s: 66, lateral: 0 },
    { s: 156, lateral: -3.2 },
    { s: 240, lateral: 3.0 },
    { s: 320, lateral: 0 },
    { s: 396, lateral: -2.5 },
  ],
  itemRows: [
    { s: 34, count: 4 },
    { s: 146, count: 4 },
    { s: 268, count: 4 },
    { s: 358, count: 4 },
  ],
  decor: [
    { kind: 'start_gate', s: 16 },
    { kind: 'finish_arch' },
    { kind: 'tree', zone: [0, 480], side: 'both', every: 11, offset: 14 },
    { kind: 'tree', zone: [0, 480], side: 'both', every: 16, offset: 22 },
    { kind: 'fence', zone: [20, 455], side: 'both', every: 6, offset: 13.4 },
    { kind: 'lamp', zone: [24, 456], side: 'both', every: 36, offset: 13.5 },
    { kind: 'house', zone: [420, 470], side: 'both', every: 24, offset: 19 },
    { kind: 'present', zone: [435, 472], side: 'both', every: 18, offset: 14.5 },
    { kind: 'candy', zone: [100, 380], side: 'both', every: 28, offset: 14 },
  ],
};
