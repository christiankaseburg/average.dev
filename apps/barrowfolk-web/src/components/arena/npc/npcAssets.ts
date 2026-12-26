import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  NPC_REGISTRY as SHARED_NPC_REGISTRY,
  type NpcAction,
  type NpcType,
} from '@average.dev/barrowfolk-shared';

export const ALL_NPC_ACTIONS: readonly NpcAction[] = [
  'idle',
  'walking',
  'attacking',
  'hurt',
  'dead',
] as const;

export const NPC_ACTION_LABELS: Readonly<Record<NpcAction, string>> = {
  idle: 'Idle',
  walking: 'Walk',
  attacking: 'Attack',
  hurt: 'Hurt',
  dead: 'Death',
};

export interface ResolvedNpcClips {
  clipsByAction: Partial<Record<NpcAction, THREE.AnimationClip>>;
  availableActions: NpcAction[];
}

/**
 * Matches loaded glTF animation clips against an NPC definition's semantic
 * `NpcAction -> clipName` map (case-insensitive fallback).
 */
export function resolveNpcClips(
  animations: readonly THREE.AnimationClip[],
  animationNames: Readonly<Record<NpcAction, string>>
): ResolvedNpcClips {
  const clipsByAction: Partial<Record<NpcAction, THREE.AnimationClip>> = {};
  const availableActions: NpcAction[] = [];

  for (const action of ALL_NPC_ACTIONS) {
    const expected = animationNames[action];
    if (!expected) continue;
    const lowered = expected.toLowerCase();
    const match =
      animations.find((clip) => clip.name === expected) ??
      animations.find((clip) => clip.name.toLowerCase() === lowered);
    if (match) {
      clipsByAction[action] = match;
      availableActions.push(action);
    }
  }

  return { clipsByAction, availableActions };
}

/**
 * Client-side visual registry for NPC entities.
 *
 * Server-owns-semantics / client-owns-presentation contract:
 * The server broadcasts high-level `NpcAction` strings (`idle`, `walking`,
 * `attacking`, `hurt`, `dead`) and `NpcType` ids sourced from
 * `@average.dev/barrowfolk-shared` `NPC_REGISTRY`.
 */
export interface NpcVisualDefinition {
  npcType: NpcType;
  label: string;
  targetHeight: number;
  modelUrl?: string;
  /** Maps semantic server NpcAction to future GLB animation clip names. */
  animations: Readonly<Record<NpcAction, string>>;
}

export const NPC_REGISTRY: Readonly<Record<NpcType, NpcVisualDefinition>> = {
  harpy_creep: {
    npcType: 'harpy_creep',
    label: SHARED_NPC_REGISTRY.harpy_creep.label,
    targetHeight: SHARED_NPC_REGISTRY.harpy_creep.targetHeight,
    modelUrl: SHARED_NPC_REGISTRY.harpy_creep.modelUrl,
    animations: {
      idle: 'Idle',
      walking: 'Walk',
      attacking: 'Attack',
      hurt: 'Hurt',
      dead: 'Death',
    },
  },
  minotaur_boss: {
    npcType: 'minotaur_boss',
    label: SHARED_NPC_REGISTRY.minotaur_boss.label,
    targetHeight: SHARED_NPC_REGISTRY.minotaur_boss.targetHeight,
    modelUrl: SHARED_NPC_REGISTRY.minotaur_boss.modelUrl,
    animations: {
      idle: 'Idle',
      walking: 'Walk',
      attacking: 'Attack',
      hurt: 'Hurt',
      dead: 'Death',
    },
  },
  gorlock_boss: {
    npcType: 'gorlock_boss',
    label: SHARED_NPC_REGISTRY.gorlock_boss.label,
    targetHeight: SHARED_NPC_REGISTRY.gorlock_boss.targetHeight,
    modelUrl: SHARED_NPC_REGISTRY.gorlock_boss.modelUrl,
    animations: {
      idle: 'Idle',
      walking: 'Walk',
      attacking: 'Attack',
      hurt: 'Hurt',
      dead: 'Death',
    },
  },
};

export function getNpcVisualDefinition(npcType: NpcType): NpcVisualDefinition {
  return NPC_REGISTRY[npcType] ?? NPC_REGISTRY.harpy_creep;
}

/**
 * Clones a loaded NPC glTF scene, enables shadow casting/receiving, centers X/Z
 * at the origin, grounds min.y at 0, and scales uniformly to `targetHeight`.
 */
export function normalizeNpcScene(
  source: THREE.Object3D,
  targetHeight: number
): THREE.Group {
  const clone = cloneSkinned(source);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj instanceof THREE.SkinnedMesh) {
        obj.frustumCulled = false;
      }
    }
  });

  const inner = new THREE.Group();
  inner.add(clone);
  inner.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(inner);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  const scale = targetHeight / Math.max(size.y, 0.01);
  clone.position.set(-center.x, -box.min.y, -center.z);

  const wrapper = new THREE.Group();
  wrapper.add(inner);
  wrapper.scale.setScalar(scale);
  return wrapper;
}
