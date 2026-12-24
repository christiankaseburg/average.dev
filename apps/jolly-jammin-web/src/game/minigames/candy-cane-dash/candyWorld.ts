import { createCandyColliders } from '@average.dev/jolly-jammin-shared';
import type { ClientWorld } from '../ClientMinigameModule';

/** Shared Candy colliders (static; hazards are server-side and rendered from entity samples). */
export function createCandyWorld(): ClientWorld {
  return {
    colliders: createCandyColliders(),
    sync(): void {
      /* The course is static: nothing to sync. */
    },
  };
}
