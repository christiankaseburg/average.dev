import type { PlayerAnimState } from '@average.dev/goofy-goofer-shared';

/**
 * The pose an avatar is currently DRAWN at. Written once per frame by `PlayerAvatar` (after
 * interpolation / prediction) and read by everything else that needs to follow a player
 * (camera, effects, name tags). Plain mutable objects: nothing here goes through React state.
 */
export interface AvatarPose {
  valid: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  anim: PlayerAnimState | '';
  active: boolean;
  grounded: boolean;
  /** Visual scale multiplier (default 1; Feast Square grows players dynamically). */
  scale: number;
  /** Active sleigh drift direction (-1/0/1) for zero-latency local rail/spark feedback. */
  driftDir?: number;
  /** Active sleigh drift charge (seconds) for zero-latency local rail/spark feedback. */
  driftCharge?: number;
  /** True while holding Tuck in Downhill Sleigh for aero crouch, wind streaks & speed rush. */
  tucking?: boolean;
}

export function createPose(): AvatarPose {
  return {
    valid: false,
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    vx: 0,
    vz: 0,
    anim: '',
    active: true,
    grounded: true,
    scale: 1,
    driftDir: 0,
    driftCharge: 0,
    tucking: false,
  };
}

export class PoseRegistry {
  private readonly poses = new Map<string, AvatarPose>();

  /** Returns the pose for a session id, creating it on first use (stable object identity). */
  ensure(sessionId: string): AvatarPose {
    let pose = this.poses.get(sessionId);
    if (!pose) {
      pose = createPose();
      this.poses.set(sessionId, pose);
    }
    return pose;
  }

  get(sessionId: string): AvatarPose | undefined {
    return this.poses.get(sessionId);
  }

  remove(sessionId: string): void {
    this.poses.delete(sessionId);
  }

  /** The valid, active pose furthest along -Z (the race leader), or null. No allocations. */
  findLeader(): AvatarPose | null {
    let best: AvatarPose | null = null;
    for (const pose of this.poses.values()) {
      if (!pose.valid || !pose.active) continue;
      if (!best || pose.z < best.z) best = pose;
    }
    return best;
  }

  /** The valid, active pose with the largest visual scale (used for Feast spectating), or null. */
  findBiggest(): AvatarPose | null {
    let best: AvatarPose | null = null;
    for (const pose of this.poses.values()) {
      if (!pose.valid || !pose.active) continue;
      if (!best || pose.scale > best.scale) best = pose;
    }
    return best;
  }

  forEach(fn: (pose: AvatarPose, sessionId: string) => void): void {
    this.poses.forEach(fn);
  }

  clear(): void {
    this.poses.clear();
  }
}
