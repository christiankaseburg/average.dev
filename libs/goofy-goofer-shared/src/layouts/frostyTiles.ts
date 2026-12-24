import type { FrostyDropSpeedId } from '../minigameSettings';
import { createBox, type BoxCollider } from '../physics/colliders';

export const FROSTY_TILES = {
  gridSize: 6,
  tileSpacing: 2.0,
  tileSize: 1.9,
  tileThickness: 0.5,
  /** Players below this Y are eliminated. */
  killY: -3.5,
  /** Hard cap for a round. */
  matchCapSeconds: 120,
  firstDropDelaySeconds: 3,
  shakeSeconds: 1.2,
  fallSeconds: 0.8,
  startDropInterval: 2.5,
  endDropInterval: 0.6,
  rampSeconds: 60,
  /** Solo mode ends after surviving this long once a single tile is left. */
  soloLastTileSeconds: 10,
} as const;

export type FrostyTileState = 'idle' | 'shaking' | 'falling' | 'gone';

export interface FrostyDropPreset {
  firstDropDelaySeconds: number;
  shakeSeconds: number;
  startDropInterval: number;
  endDropInterval: number;
  rampSeconds: number;
}

export const FROSTY_DROP_PRESETS: Readonly<Record<FrostyDropSpeedId, FrostyDropPreset>> = {
  slow: {
    firstDropDelaySeconds: 3.5,
    shakeSeconds: 1.4,
    startDropInterval: 3.2,
    endDropInterval: 0.9,
    rampSeconds: 60,
  },
  normal: {
    firstDropDelaySeconds: FROSTY_TILES.firstDropDelaySeconds,
    shakeSeconds: FROSTY_TILES.shakeSeconds,
    startDropInterval: FROSTY_TILES.startDropInterval,
    endDropInterval: FROSTY_TILES.endDropInterval,
    rampSeconds: FROSTY_TILES.rampSeconds,
  },
  fast: {
    firstDropDelaySeconds: 1.5,
    shakeSeconds: 0.9,
    startDropInterval: 1.5,
    endDropInterval: 0.35,
    rampSeconds: 45,
  },
  chaos: {
    firstDropDelaySeconds: 0.8,
    shakeSeconds: 0.7,
    startDropInterval: 0.85,
    endDropInterval: 0.18,
    rampSeconds: 35,
  },
};

export function getFrostyDropPreset(speedId: unknown): FrostyDropPreset {
  if (speedId === 'slow' || speedId === 'normal' || speedId === 'fast' || speedId === 'chaos') {
    return FROSTY_DROP_PRESETS[speedId];
  }
  return FROSTY_DROP_PRESETS.normal;
}

export function frostyTileId(row: number, col: number): string {
  return `tile_${row}_${col}`;
}

export function frostyTileCenter(row: number, col: number): { x: number; z: number } {
  const half = (FROSTY_TILES.gridSize - 1) / 2;
  return {
    x: (col - half) * FROSTY_TILES.tileSpacing,
    z: (row - half) * FROSTY_TILES.tileSpacing,
  };
}

export function createFrostyColliders(): BoxCollider[] {
  const out: BoxCollider[] = [];
  for (let row = 0; row < FROSTY_TILES.gridSize; row += 1) {
    for (let col = 0; col < FROSTY_TILES.gridSize; col += 1) {
      const { x, z } = frostyTileCenter(row, col);
      out.push(
        createBox(
          frostyTileId(row, col),
          x,
          -FROSTY_TILES.tileThickness / 2,
          z,
          FROSTY_TILES.tileSize,
          FROSTY_TILES.tileThickness,
          FROSTY_TILES.tileSize
        )
      );
    }
  }
  return out;
}

/** Spawn points (feet position) spread around the grid, on tiles. */
export function frostySpawnPoints(): { x: number; y: number; z: number; faceY: number }[] {
  const picks: [number, number][] = [
    [1, 1],
    [1, 4],
    [4, 4],
    [4, 1],
  ];
  return picks.map(([row, col]) => {
    const { x, z } = frostyTileCenter(row, col);
    return { x, y: 0, z, faceY: Math.atan2(-x, -z) };
  });
}

/** Seconds between tile drops given elapsed round time and active drop preset. */
export function frostyDropInterval(
  elapsedSeconds: number,
  preset: FrostyDropPreset = FROSTY_DROP_PRESETS.normal,
): number {
  const t = Math.min(Math.max(elapsedSeconds / preset.rampSeconds, 0), 1);
  return preset.startDropInterval + (preset.endDropInterval - preset.startDropInterval) * t;
}
