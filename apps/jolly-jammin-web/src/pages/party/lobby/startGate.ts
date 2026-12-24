import type { PartySnapshot, PlayerView } from '../../../state/partyStore';

type StartGateInput = Pick<
  PartySnapshot,
  'players' | 'modeKind' | 'singleMinigameId' | 'tournamentMinigameIds'
>;

function listNames(players: readonly PlayerView[]): string {
  const names = players.map((p) => p.name || 'A player');
  if (names.length <= 2) return names.join(' and ');
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

/**
 * Why the leader cannot start yet, or `null` when the party is good to go.
 * Pure so the same rules can be unit tested and reused by any UI.
 */
export function getStartBlockReason(snapshot: StartGateInput): string | null {
  const { players } = snapshot;
  if (players.length === 0) return 'Waiting for players to join…';

  if (snapshot.modeKind === 'single' && !snapshot.singleMinigameId) {
    return 'Pick a game first.';
  }

  if (
    snapshot.modeKind === 'tournament' &&
    snapshot.tournamentMinigameIds &&
    snapshot.tournamentMinigameIds.length === 0
  ) {
    return 'Pick at least one game for the tournament.';
  }

  const offline = players.filter((p) => !p.connected);
  if (offline.length > 0) return `Waiting for ${listNames(offline)} to reconnect…`;

  const noCharacter = players.filter((p) => !p.characterId);
  if (noCharacter.length > 0) {
    return `${listNames(noCharacter)} still ${noCharacter.length === 1 ? 'needs' : 'need'} to pick a character.`;
  }

  const notReady = players.filter((p) => !p.isReady);
  if (notReady.length > 0) {
    return `Waiting for ${listNames(notReady)} to get ready.`;
  }

  return null;
}
