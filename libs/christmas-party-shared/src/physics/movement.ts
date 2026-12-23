import type { FeastPlayerSnapshot, PlayerAnimState, RacerSnapshot } from '../types';
import { createBody, deriveAnim, type PlayerBody } from './body';
import { PLAYER_RADIUS } from './constants';
import type { Collider } from './colliders';
import { stepPlayer, type MoveInput } from './step';

/**
 * A pluggable integrator for player bodies. Walking minigames use `WALK_MOVEMENT`; Sleigh Race
 * swaps in a vehicle model. Server and client prediction use the SAME model.
 */
export interface BodyCollision {
  /** Indices into the bodies array passed to `collide`. */
  a: number;
  b: number;
  /** Closing speed in m/s. */
  strength: number;
}

export interface MovementModel<B extends PlayerBody = PlayerBody> {
  readonly id: 'walk' | 'sleigh' | 'downhill_sleigh' | 'feast';
  createBody(x: number, y: number, z: number, faceY: number): B;
  step(body: B, input: MoveInput, world: readonly Collider[], dt: number, now: number): void;
  deriveAnim(body: B, now: number): PlayerAnimState;
  /** Radius used by `separateBodies`. */
  separationRadius: number;
  /** Optional body-vs-body collision response (replaces plain separation). Returns notable bumps. */
  collide?(bodies: B[], now: number): BodyCollision[];
  /** Whether the shared push attack is active (sleighs use the button for items). */
  allowsPush: boolean;
  /** Restores model-specific body fields from a server racer snapshot (client reconciliation). */
  hydrate?(body: B, snapshot: RacerSnapshot, now: number): void;
  /** Restores Feast Square body fields from a server feast snapshot (client reconciliation). */
  hydrateFeast?(body: B, snapshot: FeastPlayerSnapshot, now: number): void;
}

export const WALK_MOVEMENT: MovementModel = {
  id: 'walk',
  createBody,
  step: stepPlayer,
  deriveAnim,
  separationRadius: PLAYER_RADIUS,
  allowsPush: true,
};
