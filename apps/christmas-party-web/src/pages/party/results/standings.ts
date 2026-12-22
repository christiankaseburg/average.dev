import type { CharacterId, PlacementEntry } from '@average.dev/christmas-party-shared';
import type { PlayerView } from '../../../state/partyStore';

export interface Standing {
  sessionId: string;
  player: PlayerView | null;
  name: string;
  characterId: CharacterId | '';
  score: number;
  /** 1-based; tied scores share the better rank. */
  rank: number;
}

/** Tournament standings: highest score first, stable by join order, ties share a rank. */
export function computeStandings(
  players: readonly PlayerView[],
  scores: Readonly<Record<string, number>>,
): Standing[] {
  const sorted = players
    .map((player) => ({ player, score: scores[player.sessionId] ?? 0 }))
    .sort((a, b) => b.score - a.score || a.player.joinOrder - b.player.joinOrder);

  return sorted.map(({ player, score }) => ({
    sessionId: player.sessionId,
    player,
    name: player.name,
    characterId: player.characterId,
    score,
    rank: 1 + sorted.filter((other) => other.score > score).length,
  }));
}

export interface PlacementRow {
  sessionId: string;
  name: string;
  characterId: CharacterId | '';
  placement: number;
  points: number;
  total: number;
}

/** Round placements joined with player info and running totals, best placement first. */
export function buildPlacementRows(
  placements: readonly PlacementEntry[],
  players: readonly PlayerView[],
  scores: Readonly<Record<string, number>>,
): PlacementRow[] {
  return [...placements]
    .sort((a, b) => a.placement - b.placement)
    .map((entry) => {
      const player = players.find((p) => p.sessionId === entry.sessionId) ?? null;
      return {
        sessionId: entry.sessionId,
        name: player?.name ?? 'Player',
        characterId: player?.characterId ?? '',
        placement: entry.placement,
        points: entry.points,
        total: scores[entry.sessionId] ?? 0,
      };
    });
}

/** Podium display order: 2nd, 1st, 3rd, 4th (winner in the middle). */
export function podiumOrder<T>(sortedBestFirst: readonly T[]): T[] {
  const [first, second, third, fourth] = sortedBestFirst;
  return [second, first, third, fourth].filter((entry): entry is T => entry !== undefined);
}
