import {
  Color,
  InstancedMesh,
  Group,
  Matrix4,
  type Mesh,
  type Object3D,
} from 'three';
import { useEffect, useMemo } from 'react';
import { getPlaceholderParts } from './placeholders';
import type { PartDef } from './parts';
import { useModel } from './useModel';

/** Extracts drawable parts from a loaded GLB scene (static meshes only). */
export function partsFromScene(scene: Object3D, tintable = false): PartDef[] {
  scene.updateMatrixWorld(true);
  const inverseRoot = new Matrix4().copy(scene.matrixWorld).invert();
  const parts: PartDef[] = [];
  scene.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    parts.push({
      geometry: mesh.geometry,
      material: mesh.material,
      local: new Matrix4().multiplyMatrices(inverseRoot, mesh.matrixWorld),
      perInstanceColor: tintable,
      fromModel: true,
    });
  });
  return parts;
}

/**
 * Parts for a logical prop key: the GLB if it is available, otherwise the procedural placeholder.
 * Gameplay code only ever passes logical keys (`'sweeper'`, `'frosty_tile'`, ...).
 */
export function useModelParts(key: string, tintable = false): PartDef[] {
  const model = useModel(key);
  return useMemo(() => {
    const fromModel = model ? partsFromScene(model.scene, tintable) : [];
    return fromModel.length > 0 ? fromModel : getPlaceholderParts(key);
  }, [model, key, tintable]);
}

export interface InstancedGroupOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/**
 * Draws `count` copies of a prop with one `InstancedMesh` per part. No per-frame allocations:
 * call `setMatrix` for the instances that changed, then `commit()`.
 */
export class InstancedGroup {
  readonly root = new Group();
  readonly count: number;
  private readonly meshes: InstancedMesh[] = [];
  private readonly parts: readonly PartDef[];
  private readonly scratch = new Matrix4();

  constructor(parts: readonly PartDef[], count: number, options: InstancedGroupOptions = {}) {
    this.parts = parts;
    this.count = count;
    for (const part of parts) {
      const mesh = new InstancedMesh(part.geometry, part.material, Math.max(1, count));
      mesh.frustumCulled = false;
      mesh.castShadow = options.castShadow ?? false;
      mesh.receiveShadow = options.receiveShadow ?? false;
      mesh.count = count;
      if (part.perInstanceColor) {
        const white = new Color(1, 1, 1);
        for (let i = 0; i < count; i += 1) mesh.setColorAt(i, white);
      }
      this.meshes.push(mesh);
      this.root.add(mesh);
    }
  }

  setMatrix(index: number, matrix: Matrix4): void {
    for (let i = 0; i < this.meshes.length; i += 1) {
      this.scratch.multiplyMatrices(matrix, this.parts[i].local);
      this.meshes[i].setMatrixAt(index, this.scratch);
    }
  }

  setColor(index: number, color: Color): void {
    for (let i = 0; i < this.meshes.length; i += 1) {
      if (this.parts[i].perInstanceColor) this.meshes[i].setColorAt(index, color);
    }
  }

  commit(): void {
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of this.meshes) mesh.dispose();
  }
}

/** Creates an InstancedGroup for the given parts and disposes the instance buffers on unmount. */
export function useInstancedGroup(
  parts: readonly PartDef[],
  count: number,
  options: InstancedGroupOptions = {},
): InstancedGroup {
  const { castShadow, receiveShadow } = options;
  const group = useMemo(
    () => new InstancedGroup(parts, count, { castShadow, receiveShadow }),
    [parts, count, castShadow, receiveShadow],
  );
  useEffect(() => () => group.dispose(), [group]);
  return group;
}
