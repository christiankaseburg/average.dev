import type { SleighTrackDefinition } from './types';

/**
 * Snowy Village Loop: a gentle clockwise loop through a gingerbread village, a pine forest,
 * past a frozen lake and a candy-cane grove.
 */
export const SNOWY_VILLAGE: SleighTrackDefinition = {
  id: 'snowy_village',
  name: 'Snowy Village Loop',
  theme: 'snowy_village',
  controlPoints: [
    [0, 30],
    [0, -35],
    [8, -65],
    [35, -82],
    [65, -75],
    [85, -55],
    [105, -25],
    [90, 10],
    [100, 45],
    [85, 75],
    [50, 90],
    [10, 86],
    [-22, 70],
    [-16, 50],
  ],
  width: 14,
  shoulder: 6,
  laps: 3,
  sectors: 4,
  itemRows: [
    { s: 60, count: 4 },
    { s: 150, count: 4 },
    { s: 250, count: 4 },
    { s: 340, count: 4 },
  ],
  boostPads: [
    { s: 105, lateral: 0 },
    { s: 205, lateral: -3 },
    { s: 300, lateral: 3 },
  ],
  obstacles: [
    { id: 'snowman_1', s: 180, lateral: 4, radius: 0.9 },
    { id: 'snowman_2', s: 320, lateral: -4, radius: 0.9 },
  ],
  decor: [
    { kind: 'gate', s: 0, lateral: 0 },
    { kind: 'house', zone: [10, 95], side: 'both', every: 20, offset: 20 },
    { kind: 'lamp', zone: [0, 110], side: 'both', every: 22, offset: 15 },
    { kind: 'tree', zone: [100, 215], side: 'both', every: 6, offset: 16 },
    { kind: 'lake', s: 255, side: 1, offset: 40 },
    { kind: 'fence', zone: [225, 285], side: 'both', every: 1.9, offset: 14 },
    { kind: 'candy', zone: [290, 350], side: 'both', every: 8, offset: 16 },
    { kind: 'tree', zone: [350, 440], side: 'both', every: 7, offset: 17 },
    { kind: 'present', zone: [150, 215], side: 'both', every: 25, offset: 18 },
    { kind: 'tree', zone: [0, 440], side: 'both', every: 9, offset: 28 },
  ],
};
