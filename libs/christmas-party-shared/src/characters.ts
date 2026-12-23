export const CHARACTER_IDS = ['gingerbread', 'snowman', 'santa', 'grumpy', 'scrooge'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export interface CharacterDefinition {
  id: CharacterId;
  /** Display name. Change here only (e.g. to rename before a public release). */
  displayName: string;
  tagline: string;
  /** UI accent color. */
  accent: string;
  /** Logical asset key resolved through the client asset manifest. */
  modelKey: string;
  /** Logical thumbnail key resolved through the client asset manifest. */
  thumbnailKey: string;
}

export const CHARACTER_REGISTRY: Readonly<Record<CharacterId, CharacterDefinition>> = {
  gingerbread: {
    id: 'gingerbread',
    displayName: 'Ginger',
    tagline: 'Fresh out of the oven!',
    accent: '#C8742F',
    modelKey: 'character_gingerbread',
    thumbnailKey: 'thumb_gingerbread',
  },
  snowman: {
    id: 'snowman',
    displayName: 'Frosty Pal',
    tagline: 'Cool as ice!',
    accent: '#4FB6EC',
    modelKey: 'character_snowman',
    thumbnailKey: 'thumb_snowman',
  },
  santa: {
    id: 'santa',
    displayName: 'Santa',
    tagline: 'Ho ho hold on tight!',
    accent: '#D7263D',
    modelKey: 'character_santa',
    thumbnailKey: 'thumb_santa',
  },
  grumpy: {
    id: 'grumpy',
    displayName: 'The Grinch',
    tagline: 'Mean, green, and sneaky!',
    accent: '#5CB338',
    modelKey: 'character_grumpy',
    thumbnailKey: 'thumb_grumpy',
  },
  scrooge: {
    id: 'scrooge',
    displayName: 'The Scrooge',
    tagline: 'Bah, humbug — out of my way!',
    accent: '#6C5CE7',
    modelKey: 'character_scrooge',
    thumbnailKey: 'thumb_scrooge',
  },
};

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && (CHARACTER_IDS as readonly string[]).includes(value);
}
