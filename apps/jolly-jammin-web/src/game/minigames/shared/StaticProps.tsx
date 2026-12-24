import { useLayoutEffect } from 'react';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { useInstancedGroup, useModelParts } from '../../../assets/InstancedGroup';

export interface PropTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

/** Deterministic PRNG so scenery is identical for every player and every round. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tmpPos = new Vector3();
const tmpQuat = new Quaternion();
const tmpEuler = new Euler();
const tmpScale = new Vector3();
const tmpMatrix = new Matrix4();

export interface StaticPropsProps {
  /** Logical asset key; renders the GLB if available, the procedural placeholder otherwise. */
  assetKey: string;
  transforms: readonly PropTransform[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/** Many copies of a static prop with one draw call per part. Matrices are written once. */
export function StaticProps({ assetKey, transforms, castShadow, receiveShadow }: StaticPropsProps) {
  const parts = useModelParts(assetKey);
  const group = useInstancedGroup(parts, transforms.length, { castShadow, receiveShadow });

  useLayoutEffect(() => {
    transforms.forEach((t, i) => {
      tmpPos.set(t.x, t.y, t.z);
      tmpQuat.setFromEuler(tmpEuler.set(0, t.rotY, 0));
      tmpScale.setScalar(t.scale);
      group.setMatrix(i, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale));
    });
    group.commit();
  }, [group, transforms]);

  return <primitive object={group.root} />;
}
