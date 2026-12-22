import { PLACEMENT_POINTS } from './constants';
import type { PlacementEntry } from './types';

/**
 * Converts ordered placement groups into points. Each inner array is a group of tied players.
 * Tied players all receive the points of the highest placement they share, and the next group
 * starts after the whole tied group (competition ranking: 1, 1, 3, 4).
 */
export function placementsToEntries(groups: readonly (readonly string[])[]): PlacementEntry[] {
  const entries: PlacementEntry[] = [];
  let rank = 0;
  for (const group of groups) {
    for (const sessionId of group) {
      entries.push({
        sessionId,
        placement: rank + 1,
        points: PLACEMENT_POINTS[rank] ?? 0,
      });
    }
    rank += group.length;
  }
  return entries;
}

export function mergeScores(
  totals: Readonly<Record<string, number>>,
  entries: readonly PlacementEntry[]
): Record<string, number> {
  const next: Record<string, number> = { ...totals };
  for (const entry of entries) {
    next[entry.sessionId] = (next[entry.sessionId] ?? 0) + entry.points;
  }
  return next;
}

/** Groups session ids by total score (descending). Ties share a group. */
export function rankTotals(totals: Readonly<Record<string, number>>): string[][] {
  const byScore = new Map<number, string[]>();
  for (const [sessionId, score] of Object.entries(totals)) {
    const bucket = byScore.get(score) ?? [];
    bucket.push(sessionId);
    byScore.set(score, bucket);
  }
  return [...byScore.entries()].sort((a, b) => b[0] - a[0]).map(([, ids]) => ids);
}
