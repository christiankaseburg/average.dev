import { SLEIGH } from '@average.dev/christmas-party-shared';

/** Placement of the parts of the sleigh GLB (glTF axes, metres, relative to the sleigh origin). */
export const VEHICLE_LAYOUT = {
  /** Where the seated character's feet-origin goes (the `Seat` empty). */
  seat: [0, 0.55, -0.3],
  /** Reindeer origins (hooves). The lead reindeer (red nose) runs on the -X side. */
  reindeerZ: 2.7,
  reindeerX: 0.62,
  /** Shifts the whole vehicle back so the physics centre sits mid-vehicle. */
  centreOffsetZ: -1.3,
  /** Visual height of the status auras. */
  auraCentre: [0, 1.0, 1.3],
  auraScale: [1.8, 1.4, 3.9],
} as const;

const MAX_LEAN = 0.3;

/** Roll (radians about +Z) that leans the sleigh into a turn. Left turns have positive yaw rate. */
export function leanFromYawRate(yawRate: number): number {
  return -Math.max(-MAX_LEAN, Math.min(MAX_LEAN, yawRate * 0.1));
}

/** Playback speed of the reindeer gallop clip for a ground speed in m/s. */
export function gallopTimeScale(speed: number): number {
  return Math.max(0.6, Math.min(2.2, 0.6 + (Math.abs(speed) / SLEIGH.topSpeed) * 1.6));
}

/** Total yaw (radians) of the spin-out animation after `spinLeft` seconds remain (2 full turns, eased). */
export function spinAngle(spinLeft: number, total: number = SLEIGH.spinSeconds): number {
  if (spinLeft <= 0) return 0;
  const progress = 1 - Math.min(1, spinLeft / total);
  const eased = 1 - (1 - progress) * (1 - progress);
  return eased * Math.PI * 4;
}

/** Little hop while drifting (metres), driven by the drift charge. */
export function hopHeight(driftDir: number, time: number): number {
  if (driftDir === 0) return 0;
  return 0.05 + Math.abs(Math.sin(time * 14)) * 0.05;
}

/** Exponential smoothing toward a target (frame-rate independent). */
export function smoothTo(current: number, target: number, dt: number, rate: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * Math.max(0, dt)));
}

export type ReindeerState = 'Gallop' | 'Idle' | 'Dizzy' | 'Cheer';

export function reindeerStateFor(anim: string, speed: number): ReindeerState {
  if (anim === 'knocked') return 'Dizzy';
  if (anim === 'celebrate') return 'Cheer';
  return Math.abs(speed) > 1 ? 'Gallop' : 'Idle';
}
