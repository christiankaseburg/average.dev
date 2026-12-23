import {
  DEFAULT_SLEIGH_TRACK_ID,
  buildTrack,
  createSleighColliders,
  createSleighMovement,
  getSleighTrack,
  type BuiltTrack,
  type SleighTrackDefinition,
} from '@average.dev/christmas-party-shared';
import type { ClientWorld } from '../ClientMinigameModule';

export interface SleighTrackBundle {
  def: SleighTrackDefinition;
  built: BuiltTrack;
}

const bundles = new Map<string, SleighTrackBundle>();

/** The track definition + its built polyline (shared with the server through the shared lib). */
export function getSleighTrackBundle(id: string = DEFAULT_SLEIGH_TRACK_ID): SleighTrackBundle {
  let bundle = bundles.get(id);
  if (!bundle) {
    const def = getSleighTrack(id);
    bundle = { def, built: buildTrack(def) };
    bundles.set(id, bundle);
  }
  return bundle;
}

/** Client world for local prediction: the same colliders + sleigh movement the server uses. */
export function createSleighWorld(): ClientWorld {
  const bundle = getSleighTrackBundle();
  return {
    colliders: createSleighColliders(bundle.def, bundle.built),
    movement: createSleighMovement(bundle.built),
    track: bundle,
    sync(): void {
      /* Obstacles are static; item boxes/traps are rendered from entity samples. */
    },
  };
}
