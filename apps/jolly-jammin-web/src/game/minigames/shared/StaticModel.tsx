import { useMemo, type ReactElement } from 'react';
import type { Mesh } from 'three';
import { cloneModelScene, useModel } from '../../../assets/useModel';

export interface StaticModelProps {
  assetKey: string;
  /** Rendered while the model is unavailable (missing asset or still loading). */
  fallback?: ReactElement | null;
  position?: [number, number, number];
  receiveShadow?: boolean;
}

/** One-off static scenery from a logical asset key (e.g. the cocoa lake or arena decor). */
export function StaticModel({ assetKey, fallback = null, position, receiveShadow }: StaticModelProps) {
  const model = useModel(assetKey);
  const root = useMemo(() => {
    if (!model) return null;
    const clone = cloneModelScene(model);
    clone.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) mesh.receiveShadow = Boolean(receiveShadow);
    });
    return clone;
  }, [model, receiveShadow]);

  if (!root) return fallback;
  return <primitive object={root} position={position} />;
}
