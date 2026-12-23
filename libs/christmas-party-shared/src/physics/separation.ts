import type { PlayerBody } from './body';
import { PLAYER_HEIGHT, PLAYER_RADIUS } from './constants';

/** Softly pushes overlapping players apart in XZ. Deterministic for a given array order. */
export function separateBodies(bodies: readonly PlayerBody[], radius: number = PLAYER_RADIUS): void {
  const minDist = radius * 2;
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      if (Math.abs(a.y - b.y) >= PLAYER_HEIGHT) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= minDist) continue;
      const nx = dist < 1e-4 ? 1 : dx / dist;
      const nz = dist < 1e-4 ? 0 : dz / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.z -= nz * overlap;
      b.x += nx * overlap;
      b.z += nz * overlap;
    }
  }
}
