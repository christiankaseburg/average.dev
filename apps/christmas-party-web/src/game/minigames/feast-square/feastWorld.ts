import {
  DEFAULT_FEAST_MAP_ID,
  FEAST_MOVEMENT,
  createFeastColliders,
  getFeastMap,
  type FeastMapDefinition,
} from '@average.dev/christmas-party-shared';
import type { ClientWorld } from '../ClientMinigameModule';

export function getActiveFeastMap(mapId: string = DEFAULT_FEAST_MAP_ID): FeastMapDefinition {
  return getFeastMap(mapId);
}

/** Shared colliders + Feast Square movement model for local prediction. */
export function createFeastWorld(mapId: string = DEFAULT_FEAST_MAP_ID): ClientWorld {
  const def = getActiveFeastMap(mapId);
  return {
    colliders: createFeastColliders(def),
    movement: FEAST_MOVEMENT,
    sync: () => undefined,
  };
}
