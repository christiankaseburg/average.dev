import * as THREE from 'three';
import type { ModelInstanceOverrides } from '@average.dev/palisade-shared';

const OWNED_MATERIAL_FLAG = 'palisadeOwnedOverrideMaterial';
const ORIGINAL_COLOR_KEY = 'palisadeOriginalColorHex';

type TintableMaterial = THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;

function isTintableMaterial(material: THREE.Material): material is TintableMaterial {
  return (
    material instanceof THREE.MeshStandardMaterial ||
    material instanceof THREE.MeshPhysicalMaterial
  );
}

/**
 * Produces a deterministic comparison key for a ModelInstanceOverrides payload
 * so scene layers can detect override updates without knowing model-specific fields.
 */
export function serializeModelOverrides(
  overrides?: ModelInstanceOverrides | null
): string {
  const materialColors = overrides?.materialColors;
  if (!materialColors) {
    return '';
  }
  const keys = Object.keys(materialColors).sort();
  if (keys.length === 0) {
    return '';
  }
  return keys.map((key) => `${key}=${materialColors[key].toUpperCase()}`).join('|');
}

/**
 * Applies generic per-instance material overrides to `root` by exact GLTF material name.
 * Clones matched materials once per instance (recording original color for clean reverts)
 * so cached template materials in AssetManager are never mutated.
 */
export function applyModelOverrides(
  root: THREE.Object3D,
  overrides?: ModelInstanceOverrides | null
): void {
  const colorMap = overrides?.materialColors;
  const clonedMap = new Map<THREE.Material, TintableMaterial>();

  const applyToMaterial = (material: THREE.Material): THREE.Material => {
    if (!isTintableMaterial(material)) {
      return material;
    }

    const hasOverride =
      colorMap !== undefined &&
      Object.prototype.hasOwnProperty.call(colorMap, material.name);
    const isOwned = material.userData?.[OWNED_MATERIAL_FLAG] === true;

    if (isOwned) {
      if (hasOverride) {
        material.color.set(colorMap[material.name]);
      } else if (typeof material.userData?.[ORIGINAL_COLOR_KEY] === 'string') {
        material.color.set(material.userData[ORIGINAL_COLOR_KEY]);
      }
      return material;
    }

    if (!hasOverride) {
      return material;
    }

    const existingClone = clonedMap.get(material);
    if (existingClone) {
      return existingClone;
    }

    const originalHex = `#${material.color.getHexString()}`.toUpperCase();
    const cloned = material.clone();
    cloned.userData = {
      ...cloned.userData,
      [OWNED_MATERIAL_FLAG]: true,
      [ORIGINAL_COLOR_KEY]: originalHex,
    };
    cloned.color.set(colorMap[material.name]);
    clonedMap.set(material, cloned);
    return cloned;
  };

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }
    if (Array.isArray(child.material)) {
      child.material = child.material.map(applyToMaterial);
    } else if (child.material) {
      child.material = applyToMaterial(child.material);
    }
  });
}

/**
 * Disposes any per-instance cloned override materials owned by `root`.
 */
export function disposeOwnedMaterials(root: THREE.Object3D): void {
  const toDispose = new Set<THREE.Material>();

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }
    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];
    for (const mat of materials) {
      if (mat && mat.userData?.[OWNED_MATERIAL_FLAG] === true) {
        toDispose.add(mat);
      }
    }
  });

  for (const mat of toDispose) {
    mat.dispose();
  }
}
