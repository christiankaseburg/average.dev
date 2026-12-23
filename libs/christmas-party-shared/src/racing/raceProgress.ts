import { mod, sectorOf, type BuiltTrack } from './track';

/**
 * Lap counting via sectors: the global sector counter only moves by ±1 sector at a time, so
 * reversing over the line or cutting across the infield never gives lap credit.
 * `g = -1` is the starting grid (last sector of "lap 0"); `g = 0` is the start of lap 1.
 */
export interface LapProgress {
  g: number;
}

export function createLapProgress(): LapProgress {
  return { g: -1 };
}

export function lapOf(progress: LapProgress, sectors: number): number {
  return Math.floor(progress.g / sectors) + 1;
}

/** Advances the counter for a new arc-length position; returns the lap number when a new lap began. */
export function advanceLapProgress(progress: LapProgress, track: BuiltTrack, s: number): number | null {
  const sectors = track.shape.sectors;
  const current = mod(progress.g, sectors);
  const next = sectorOf(track, s);
  let delta = mod(next - current + sectors / 2, sectors) - sectors / 2;
  if (sectors % 2 === 0 && delta === -sectors / 2) delta = sectors / 2;
  if (delta === 1) {
    progress.g += 1;
    if (mod(progress.g, sectors) === 0) return lapOf(progress, sectors);
  } else if (delta === -1) {
    progress.g -= 1;
  }
  return null;
}

/** Monotone race distance used for ranking: whole laps plus position within the lap. */
export function raceDistance(progress: LapProgress, track: BuiltTrack, s: number): number {
  const lap = lapOf(progress, track.shape.sectors);
  const base = Math.max(0, lap - 1) * track.length;
  // Before the first crossing the grid sits just behind the line: s is near `length`.
  const within = lap === 0 && s > track.length / 2 ? s - track.length : s;
  return base + within;
}

export interface RankEntry {
  id: string;
  distance: number;
  /** Finished racers rank by finish order ahead of everyone else. */
  finishRank: number | null;
}

/** Returns ids ordered best first. */
export function rankRacers(entries: readonly RankEntry[]): string[] {
  return [...entries]
    .sort((a, b) => {
      if (a.finishRank !== null && b.finishRank !== null) return a.finishRank - b.finishRank;
      if (a.finishRank !== null) return -1;
      if (b.finishRank !== null) return 1;
      return b.distance - a.distance;
    })
    .map((e) => e.id);
}
