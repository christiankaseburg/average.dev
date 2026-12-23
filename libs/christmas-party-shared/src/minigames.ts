export const MINIGAME_IDS = ['frosty_tiles', 'candy_cane_dash', 'sleigh_race', 'downhill_sleigh'] as const;
export type MinigameId = (typeof MINIGAME_IDS)[number];

export type CameraPreset = 'arena-overview' | 'follow' | 'chase';
export type ControlScheme = 'on_foot' | 'sleigh' | 'downhill_sleigh';

export interface MinigameDefinition {
  id: MinigameId;
  name: string;
  blurb: string;
  /** Emoji used as a lightweight icon in menus. */
  icon: string;
  minPlayers: number;
  /** Instruction shown during loading/countdown. */
  howToPlay: string;
  /** Control hints / touch layout (default 'on_foot'). */
  controls?: ControlScheme;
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
  sleigh_race: {
    id: 'sleigh_race',
    name: 'Sleigh Race',
    blurb: 'Race your reindeer sleigh 3 laps around the village. Grab presents for power-ups!',
    icon: '🛷',
    minPlayers: 1,
    howToPlay: 'Hold ↑ to go, steer with ← →, hold Space to drift and press E to use presents!',
    controls: 'sleigh',
  },
  downhill_sleigh: {
    id: 'downhill_sleigh',
    name: 'Downhill Sleigh',
    blurb: 'Carve down the snowy mountain! Dodge obstacles, hit jumps, and grab power-ups!',
    icon: '🏔️',
    minPlayers: 1,
    howToPlay: 'Steer with ← →, tuck ↑ / brake ↓, Space to jump off ramps, and E to use power-ups!',
    controls: 'downhill_sleigh',
  },
};

export type PartyMode = { kind: 'tournament' } | { kind: 'single'; minigameId: MinigameId };

export function isMinigameId(value: unknown): value is MinigameId {
  return typeof value === 'string' && (MINIGAME_IDS as readonly string[]).includes(value);
}

export function getTournamentPlaylist(): MinigameId[] {
  return [...MINIGAME_IDS];
}
