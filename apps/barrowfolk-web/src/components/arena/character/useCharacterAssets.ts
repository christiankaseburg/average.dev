import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type * as THREE from 'three';
import type { PlayerAction } from '@average.dev/barrowfolk-shared';
import {
  ACTION_CLIP_NAME,
  ALL_MODEL_URLS,
  CHARACTER_MODEL_URL,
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
  const exact = animations.find((clip) => clip.name === expectedName);
  if (exact) return exact;
  const lowered = expectedName.toLowerCase();
  return animations.find((clip) => clip.name.toLowerCase() === lowered);
}

export function useCharacterAssets(
  modelUrl: string = CHARACTER_MODEL_URL
): CharacterAssets {
  // useDraco = false skips initializing an unused external CDN Draco decoder;
  // useMeshopt = true enables the bundled MeshoptDecoder for compressed Character GLBs.
  const characterGltf = useGLTF(modelUrl, false, true);

  return useMemo<CharacterAssets>(
    () => ({
      browDrawScene: characterGltf.scene,
      swordScene: characterGltf.scene,
      baseCharacterScene: characterGltf.scene,
      clipsByAction: {
        idle: pickClip(characterGltf.animations, ACTION_CLIP_NAME.idle),
        run: pickClip(characterGltf.animations, ACTION_CLIP_NAME.run),
        punch: pickClip(characterGltf.animations, ACTION_CLIP_NAME.punch),
        sword: pickClip(characterGltf.animations, ACTION_CLIP_NAME.sword),
        chop: pickClip(characterGltf.animations, ACTION_CLIP_NAME.chop),
        mine: pickClip(characterGltf.animations, ACTION_CLIP_NAME.mine),
        bow_draw: pickClip(characterGltf.animations, ACTION_CLIP_NAME.bow_draw),
        bow_release: pickClip(characterGltf.animations, ACTION_CLIP_NAME.bow_release),
        death: pickClip(characterGltf.animations, ACTION_CLIP_NAME.death),
      },
    }),
    [characterGltf]
  );
}

export function preloadCharacterAssets(): void {
  for (const url of ALL_MODEL_URLS) {
    useGLTF.preload(url, false, true);
  }
}
