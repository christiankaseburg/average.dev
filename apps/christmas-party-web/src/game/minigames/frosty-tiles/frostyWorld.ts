import { createFrostyColliders } from '@average.dev/christmas-party-shared';
import type { TransformBuffer } from '../../../state/transformBuffer';
import type { ClientWorld } from '../ClientMinigameModule';
import { isTileSolid } from './tileVisuals';

/** Shared Frosty colliders; tile collider `active` mirrors the tile entity state. */
export function createFrostyWorld(): ClientWorld {
  const colliders = createFrostyColliders();
  const keys = colliders.map((c) => `e:${c.id}`);
  return {
    colliders,
    sync(transforms: TransformBuffer): void {
      for (let i = 0; i < colliders.length; i += 1) {
        const sample = transforms.latest(keys[i]);
        if (sample) colliders[i].active = isTileSolid(sample.state);
      }
    },
  };
}
