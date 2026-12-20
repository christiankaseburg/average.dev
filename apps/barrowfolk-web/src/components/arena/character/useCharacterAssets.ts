import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type * as THREE from 'three';
import type { PlayerAction } from '@average.dev/barrowfolk-shared';
import {
  ACTION_CLIP_NAME,
  ALL_MODEL_URLS,
  BASE_CHARACTER_MODEL_URL,
  MODEL_URLS,
} from './characterAssets';

export interface CharacterAssets {
  browDrawScene: THREE.Object3D;
  swordScene: THREE.Object3D;
  baseCharacterScene: THREE.Object3D;
  clipsByAction: Partial<Record<PlayerAction, THREE.AnimationClip>>;
}

function pickClip(
  animations: THREE.AnimationClip[],
  expectedName: string
): THREE.AnimationClip | undefined {
  return (
    animations.find((clip) => clip.name === expectedName) ?? animations[0]
  );
}

export function useCharacterAssets(): CharacterAssets {
  const baseCharacter = useGLTF(BASE_CHARACTER_MODEL_URL);
  const idle = useGLTF(MODEL_URLS.idle);
  const run = useGLTF(MODEL_URLS.run);
  const punch = useGLTF(MODEL_URLS.punch);
  const sword = useGLTF(MODEL_URLS.sword);
  const bowDraw = useGLTF(MODEL_URLS.bow_draw);
  const bowRelease = useGLTF(MODEL_URLS.bow_release);
  const death = useGLTF(MODEL_URLS.death);

  return useMemo<CharacterAssets>(
    () => ({
      browDrawScene: bowDraw.scene,
      swordScene: sword.scene,
      baseCharacterScene: baseCharacter.scene,
      clipsByAction: {
        idle: pickClip(idle.animations, ACTION_CLIP_NAME.idle),
        run: pickClip(run.animations, ACTION_CLIP_NAME.run),
        punch: pickClip(punch.animations, ACTION_CLIP_NAME.punch),
        sword: pickClip(sword.animations, ACTION_CLIP_NAME.sword),
        bow_draw: pickClip(bowDraw.animations, ACTION_CLIP_NAME.bow_draw),
        bow_release: pickClip(bowRelease.animations, ACTION_CLIP_NAME.bow_release),
        death: pickClip(death.animations, ACTION_CLIP_NAME.death),
      },
    }),
    [baseCharacter, idle, run, punch, sword, bowDraw, bowRelease, death]
  );
}

export function preloadCharacterAssets(): void {
  for (const url of ALL_MODEL_URLS) {
    useGLTF.preload(url);
  }
}
