import type { GameEvent, MinigameId } from '@average.dev/goofy-goofer-shared';
import type { PartyState } from '../rooms/schema/PartyState';
import type { Rng } from '../party/random';
import type { PlayerSimulation } from './PlayerSimulation';

export interface MinigameContext {
  state: PartyState;
  sim: PlayerSimulation;
  emit(event: GameEvent): void;
  rng: Rng;
  /** Seconds since the round went live (frozen while paused). */
  elapsed: number;
  /** Session ids of round participants in join order. */
  participantIds(): string[];
  /** Returns the validated lobby setting value (or declared default) for the active minigame. */
  getSetting(key: string): string;
}

/**
 * A server-side minigame. Implementations own their entities and rules; shared physics, input,
 * pause handling, scoring and phases are handled by the party controller.
 */
export interface Minigame {
  readonly id: MinigameId;
  /** Spawn entities/colliders and place players. Called when the round enters `loading`. */
  setup(ctx: MinigameContext): void;
  /** Called every tick while the round is live, after player physics. */
  step(ctx: MinigameContext, dt: number): void;
  onPlayerLeave?(ctx: MinigameContext, sessionId: string): void;
  isFinished(ctx: MinigameContext): boolean;
  /** Ordered placement groups (best first); players in the same group are tied. */
  getPlacements(ctx: MinigameContext): string[][];
  /** Remove entities created by `setup`. */
  teardown(ctx: MinigameContext): void;
}

export type MinigameFactory = () => Minigame;
