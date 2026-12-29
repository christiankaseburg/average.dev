import * as THREE from 'three';
import type {
  StructureDefinition,
  WallConnectionProfile,
} from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';

const ARM_BASE_WIDTH = 0.5;
const ARM_INNER_OFFSET = 0.18;

export interface AssembledModelGroup {
  group: THREE.Group;
  dispose: () => void;
}

export interface StructurePieceSpec {
  assetKey: string;
  posX: number;
  posZ: number;
  rotY: number;
  scaleX: number;
}

/**
 * Pure layout solver returning the modular GLB piece transforms for a structure
 * (either single-model or AoE wall kit with straight/arm/post pieces).
 * Returns null if the structure has no GLB asset configuration.
 */
export function computeStructurePieceSpecs(
  def: StructureDefinition,
  wallProfile?: WallConnectionProfile
): StructurePieceSpec[] | null {
  if (def.wallAssetKeys) {
    const shape = wallProfile?.shape ?? 'isolated';
    const insets = wallProfile?.localInsets ?? { north: 0, east: 0, south: 0, west: 0 };

    if (shape === 'isolated' || shape === 'straight') {
      const west = shape === 'straight' ? insets.west : 0;
      const east = shape === 'straight' ? insets.east : 0;
      const span = 1.0 + west + east;
      return [
        {
          assetKey: def.wallAssetKeys.straight,
          posX: (east - west) / 2,
          posZ: 0,
          rotY: 0,
          scaleX: span,
        },
      ];
    }

    const postKey = def.wallAssetKeys.post ?? def.wallAssetKeys.straight;
    const armKey = def.wallAssetKeys.arm ?? def.wallAssetKeys.straight;
    const armBaseWidth = def.wallAssetKeys.arm ? ARM_BASE_WIDTH : 1.0;

    const makeArm = (
      dir: 'north' | 'east' | 'south' | 'west',
      inset: number
    ): StructurePieceSpec => {
      const start = dir === 'east' || dir === 'south' ? ARM_INNER_OFFSET : -0.5 - inset;
      const end = dir === 'east' || dir === 'south' ? 0.5 + inset : -ARM_INNER_OFFSET;
      const span = Math.max(0.05, end - start);
      const center = (start + end) / 2;
      const scaleX = span / armBaseWidth;
      if (dir === 'east') {
        return { assetKey: armKey, posX: center, posZ: 0, rotY: 0, scaleX };
      }
      if (dir === 'west') {
        return { assetKey: armKey, posX: center, posZ: 0, rotY: Math.PI, scaleX };
      }
      if (dir === 'south') {
        return { assetKey: armKey, posX: 0, posZ: center, rotY: -Math.PI / 2, scaleX };
      }
      return { assetKey: armKey, posX: 0, posZ: center, rotY: Math.PI / 2, scaleX };
    };

    if (shape === 'end') {
      const span = Math.max(0.1, 0.58 + insets.east);
      return [
        { assetKey: postKey, posX: -0.26, posZ: 0, rotY: 0, scaleX: 1 },
        {
          assetKey: armKey,
          posX: (-0.08 + 0.5 + insets.east) / 2,
          posZ: 0,
          rotY: 0,
          scaleX: span / armBaseWidth,
        },
      ];
    }

    const pieces: StructurePieceSpec[] = [
      { assetKey: postKey, posX: 0, posZ: 0, rotY: 0, scaleX: 1 },
    ];
    if (shape === 'cross') {
      pieces.push(makeArm('north', insets.north));
    }
    if (shape === 'corner' || shape === 'tee' || shape === 'cross') {
      pieces.push(makeArm('east', insets.east));
      pieces.push(makeArm('south', insets.south));
    }
    if (shape === 'tee' || shape === 'cross') {
      pieces.push(makeArm('west', insets.west));
    }
    return pieces;
  }

  if (!def.assetKey) {
    return null;
  }
  return [{ assetKey: def.assetKey, posX: 0, posZ: 0, rotY: 0, scaleX: 1 }];
}

/**
 * Attempts to assemble a GLB model group for a structure (either single-model or modular
 * AoE wall kit with straight/arm/post pieces). Returns null if any required asset is not
 * yet loaded in AssetManager.
 */
export function tryCreateStructureModelGroup(
  def: StructureDefinition,
  wallProfile: WallConnectionProfile | undefined,
  instantiateAsset: (key: string) => InstantiatedModelAsset | null
): AssembledModelGroup | null {
  const pieces = computeStructurePieceSpecs(def, wallProfile);
  if (!pieces || pieces.length === 0) {
    return null;
  }

  const instances: InstantiatedModelAsset[] = [];
  const cleanup = (): void => {
    for (const inst of instances) {
      inst.dispose();
    }
  };

  const group = new THREE.Group();
  group.name = `StructureModel_${def.id}`;

  for (const piece of pieces) {
    const inst = instantiateAsset(piece.assetKey);
    if (!inst) {
      cleanup();
      return null;
    }
    instances.push(inst);
    inst.root.position.set(piece.posX, 0, piece.posZ);
    inst.root.rotation.y = piece.rotY;
    inst.root.scale.x = piece.scaleX;
    group.add(inst.root);
  }

  return { group, dispose: cleanup };
}
