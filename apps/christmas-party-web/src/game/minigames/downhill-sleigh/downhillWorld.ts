import {
  DEFAULT_DOWNHILL_SLOPE_ID,
  buildDownhillTrack,
  createDownhillColliders,
  createDownhillMovement,
  getDownhillSlope,
  type BuiltDownhillTrack,
  type DownhillSlopeDefinition,
} from '@average.dev/christmas-party-shared';
import type { ClientWorld } from '../ClientMinigameModule';

export interface DownhillTrackBundle {
  def: DownhillSlopeDefinition;
  built: BuiltDownhillTrack;
}

const bundles = new Map<string, DownhillTrackBundle>();

export function getDownhillTrackBundle(id: string = DEFAULT_DOWNHILL_SLOPE_ID): DownhillTrackBundle {
  let bundle = bundles.get(id);
  if (!bundle) {
    const def = getDownhillSlope(id);
    bundle = { def, built: buildDownhillTrack(def) };
    bundles.set(id, bundle);
  }
  return bundle;
}

/** Client world for local prediction: shares exact colliders + 3D sled movement with the server. */
export function createDownhillWorld(): ClientWorld {
  const bundle = getDownhillTrackBundle();
  return {
    colliders: createDownhillColliders(bundle.def, bundle.built),
    movement: createDownhillMovement(bundle.built, bundle.def.jumps),
    sync(): void {
      /* Static obstacles/ramps do not move; moving hazards & item boxes come from entity samples. */
    },
  };
}
