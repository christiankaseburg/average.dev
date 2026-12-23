import type { BuiltTrack, CameraPreset, Collider, ControlScheme, MinigameId, MovementModel, SleighTrackDefinition } from '@average.dev/christmas-party-shared';
import type { ComponentType } from 'react';
import type { TransformBuffer } from '../../state/transformBuffer';
import type { AvatarPose } from '../core/poses';

/**
 * Client-side collider set for the current round. The SAME colliders the server uses
 * (from the shared layouts), with `active` flags synced from entity state so the local
 * prediction agrees with the server about e.g. fallen tiles.
 */
export interface ClientWorld {
  colliders: Collider[];
  /** Cheap per-frame sync of dynamic collider state from the latest entity samples. */
  sync(transforms: TransformBuffer): void;
  /** Movement model for local prediction (default: walking). */
  movement?: MovementModel;
  /** Sleigh Race: the built track + definition shared with the server. */
  track?: { def: SleighTrackDefinition; built: BuiltTrack };
}

export interface AvatarBodyProps {
  sessionId: string;
  /** Logical model key of the chosen character. */
  modelKey: string;
  pose: AvatarPose;
  castShadow: boolean;
  isSelf: boolean;
}

export interface SkyEnvironment {
  skyTop: string;
  skyBottom: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  /** Direction the sun light comes from (also sets the blob/shadow feel). */
  sunColor: string;
  hemiSky: string;
  hemiGround: string;
}

export type MinigameSceneProps = Record<string, never>;

/**
 * One client minigame. Adding a game = one folder under `minigames/` + one line in `registry.ts`.
 * The HUD lives in the DOM (`src/pages/**`), not here.
 */
export interface ClientMinigameModule {
  id: MinigameId;
  /** Renders the map and all entities of this minigame (inside the R3F canvas). */
  Scene: ComponentType<MinigameSceneProps>;
  camera: CameraPreset;
  /** Logical asset keys to preload during the `loading` phase (missing keys are fine). */
  preloadAssets: readonly string[];
  /** Colliders for local prediction. Called once per round. */
  createWorld: () => ClientWorld;
  /** Hide avatars of players that are out of the round (Frosty Tiles), or keep them visible. */
  hideInactiveAvatars: boolean;
  /** Replaces the default character body (e.g. a sleigh with a seated character). */
  AvatarBody?: ComponentType<AvatarBodyProps>;
  /** Name tag height above the origin (default 1.85). */
  nameTagHeight?: number;
  /** Control hints / touch layout (default 'on_foot'). */
  controls?: ControlScheme;
  environment: SkyEnvironment;
}
