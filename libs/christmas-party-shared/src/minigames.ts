export const MINIGAME_IDS = ['frosty_tiles', 'candy_cane_dash'] as const;
export type MinigameId = (typeof MINIGAME_IDS)[number];

export type CameraPreset = 'arena-overview' | 'follow';

export interface MinigameDefinition {
  id: MinigameId;
  name: string;
  blurb: string;
  /** Emoji used as a lightweight icon in menus. */
  icon: string;
  minPlayers: number;
  /** Instruction shown during loading/countdown. */
  howToPlay: string;
}

/** Tournament order is the order of this array. */
export const MINIGAME_REGISTRY: Readonly<Record<MinigameId, MinigameDefinition>> = {
  frosty_tiles: {
    id: 'frosty_tiles',
    name: 'Frosty Tiles',
    blurb: 'Stay on the floating ice tiles. Last one standing wins!',
    icon: '🧊',
    minPlayers: 1,
    howToPlay: 'Tiles shake, then fall! Keep moving and push others into the cocoa!',
  },
  candy_cane_dash: {
    id: 'candy_cane_dash',
    name: 'Candy Cane Dash',
    blurb: 'Race through the candy course. Dodge the swinging ornaments!',
    icon: '🍭',
    minPlayers: 1,
    howToPlay: 'Race to the finish! Jump the gaps and dodge the swinging ornaments!',
  },
};

export type PartyMode = { kind: 'tournament' } | { kind: 'single'; minigameId: MinigameId };

export function isMinigameId(value: unknown): value is MinigameId {
  return typeof value === 'string' && (MINIGAME_IDS as readonly string[]).includes(value);
}

export function getTournamentPlaylist(): MinigameId[] {
  return [...MINIGAME_IDS];
}
