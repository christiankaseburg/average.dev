import type { CharacterId } from '@average.dev/christmas-party-shared';

/** Fallback emoji shown until baked thumbnails exist. */
export const CHARACTER_EMOJI: Readonly<Record<CharacterId, string>> = {
  gingerbread: '🍪',
  snowman: '⛄',
  santa: '🎅',
  grumpy: '😈',
  scrooge: '🎩',
};
