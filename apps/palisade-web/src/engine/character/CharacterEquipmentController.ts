import * as THREE from 'three';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  getAssetDefinition,
  getWeaponDefinition,
  type CharacterBodyRegion,
  type EquipmentSlotId,
  type ModelInstanceOverrides,
} from '@average.dev/palisade-shared';
import {
  applyModelOverrides,
  disposeOwnedMaterials,
} from '../../assets/modelOverrides';
import { findRigNode } from '../utils/threeUtils';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { BowDrawRigController } from './BowDrawRigController';

interface MountedSlotEntry {
  slot: EquipmentSlotId;
  assetKey: string;
  mode: 'socket' | 'skinned';
  instance: InstantiatedModelAsset;
  attachedNodes: THREE.Object3D[];
  ownedSkeletons: THREE.Skeleton[];
  hidesBodyRegions: readonly CharacterBodyRegion[];
  hidesSlots: readonly EquipmentSlotId[];
}

const MATRIX_EPSILON = 1e-5;

function matricesMatch(a: THREE.Matrix4, b: THREE.Matrix4): boolean {
  for (let i = 0; i < 16; i += 1) {
    if (Math.abs(a.elements[i] - b.elements[i]) > MATRIX_EPSILON) {
      return false;
    }
  }
  return true;
}

function skeletonMatchesBonesAndInverses(
  skeleton: THREE.Skeleton,
  bones: readonly THREE.Bone[],
  inverses: readonly THREE.Matrix4[]
): boolean {
  if (skeleton.bones.length !== bones.length || skeleton.boneInverses.length !== inverses.length) {
    return false;
  }
  for (let i = 0; i < bones.length; i += 1) {
    if (skeleton.bones[i] !== bones[i] || !matricesMatch(skeleton.boneInverses[i], inverses[i])) {
      return false;
    }
  }
  return true;
}

export { findRigNode };

/**
 * Pure Three.js modular equipment & cosmetics controller implementing
 * zero-z-fighting anatomical body-region culling, slot occlusion, rigid socket
 * attachments, and shared live THREE.Skeleton rebinding (1 AnimationMixer per character).
 */
export class CharacterEquipmentController {
  private readonly characterRoot: THREE.Object3D;
  private readonly assetKey: string;
  private readonly bonesByName = new Map<string, THREE.Bone>();
  private readonly bodyRegionNodes = new Map<CharacterBodyRegion, THREE.Object3D>();
  private readonly mountedSlots = new Map<EquipmentSlotId, MountedSlotEntry>();
  private readonly skeletonHostParent: THREE.Object3D;
  private baseSkeleton: THREE.Skeleton | null = null;
  private bowDrawController: BowDrawRigController | null = null;
  private disposed = false;

  constructor(
    characterRoot: THREE.Object3D,
    assetKey: string = DEFAULT_CHARACTER_ASSET_KEY
  ) {
    this.characterRoot = characterRoot;
    this.assetKey = assetKey;
    this.skeletonHostParent = this.indexCharacterRig(characterRoot);
  }

  getEquippedAssetKey(slot: EquipmentSlotId): string | null {
    return this.mountedSlots.get(slot)?.assetKey ?? null;
  }

  getEquippedSlots(): Record<EquipmentSlotId, string> {
    const result = {} as Record<EquipmentSlotId, string>;
    for (const [slot, entry] of this.mountedSlots) {
      result[slot] = entry.assetKey;
    }
    return result;
  }

  getHiddenSlots(): EquipmentSlotId[] {
    const hidden = new Set<EquipmentSlotId>();
    for (const entry of this.mountedSlots.values()) {
      for (const occludedSlot of entry.hidesSlots) {
        hidden.add(occludedSlot);
      }
    }
    return Array.from(hidden);
  }

  isBodyRegionVisible(region: CharacterBodyRegion): boolean {
    return this.bodyRegionNodes.get(region)?.visible ?? true;
  }

  /**
   * Equips or clears an item/cosmetic in the specified slot.
   * Passing `null` removes and disposes any currently equipped instance and restores
   * any body regions or occluded slots it was hiding.
   */
  setSlot(
    slot: EquipmentSlotId,
    instance: InstantiatedModelAsset | null,
    overrides?: ModelInstanceOverrides
  ): boolean {
    if (this.disposed) {
      instance?.dispose();
      return false;
    }

    this.removeSlot(slot);
    if (!instance) {
      this.recomputeVisibility();
      return true;
    }

    const assetDef = getAssetDefinition(instance.key);
    const spec = assetDef?.equipment;
    const mode = spec?.mode ?? 'socket';
    const hidesBodyRegions = spec?.hidesBodyRegions ?? [];
    const hidesSlots = spec?.hidesSlots ?? [];

    const mountResult =
      mode === 'skinned'
        ? this.mountSkinnedAsset(instance)
        : { attachedNodes: this.mountSocketAsset(instance, spec?.socketName), ownedSkeletons: [] };
    const { attachedNodes, ownedSkeletons } = mountResult;

    if (attachedNodes.length === 0) {
      instance.dispose();
      this.recomputeVisibility();
      return false;
    }

    if (overrides) {
      for (const node of attachedNodes) {
        applyModelOverrides(node, overrides);
      }
    }

    this.mountedSlots.set(slot, {
      slot,
      assetKey: instance.key,
      mode,
      instance,
      attachedNodes,
      ownedSkeletons,
      hidesBodyRegions,
      hidesSlots,
    });
    if (slot === 'offHand') {
      this.setupBowDrawRig(instance.key, instance.root);
    }
    this.recomputeVisibility();
    return true;
  }

  getBowDrawWeight(): number {
    return this.bowDrawController?.getWeight() ?? 0;
  }

  /**
   * Drives dynamic bowstring pull-back, damped release twang, and nocked arrow
   * visibility synchronized with `Attack_Bow_Shot` normalized progress (0..1).
   */
  updateBowDraw(normalizedProgress: number, active: boolean): void {
    if (!this.bowDrawController || this.disposed) {
      return;
    }
    this.bowDrawController.update(normalizedProgress, active);
  }

  /**
   * Propagates generic MaterialInstanceOverrides to the base character and all
   * currently mounted cosmetics/gear (e.g. syncing Character_Hair across hair & moustache).
   */
  applyOverrides(overrides?: ModelInstanceOverrides | null): void {
    if (this.disposed) {
      return;
    }
    applyModelOverrides(this.characterRoot, overrides);
    for (const entry of this.mountedSlots.values()) {
      for (const node of entry.attachedNodes) {
        applyModelOverrides(node, overrides);
      }
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const slot of Array.from(this.mountedSlots.keys())) {
      this.removeSlot(slot);
    }
    for (const node of this.bodyRegionNodes.values()) {
      node.visible = true;
    }
    this.bonesByName.clear();
    this.bodyRegionNodes.clear();
    this.baseSkeleton = null;
  }

  private indexCharacterRig(root: THREE.Object3D): THREE.Object3D {
    const def = getAssetDefinition(this.assetKey);
    const regionMeshLookup = new Map<string, CharacterBodyRegion>();
    for (const region of def?.bodyRegions ?? []) {
      regionMeshLookup.set(region.meshName, region.regionId);
    }

    let hostParent: THREE.Object3D = root;
    root.traverse((obj) => {
      if (obj instanceof THREE.Bone && obj.name) {
        if (!this.bonesByName.has(obj.name)) {
          this.bonesByName.set(obj.name, obj);
        }
        const sanitized = THREE.PropertyBinding.sanitizeNodeName(obj.name);
        if (sanitized !== obj.name && !this.bonesByName.has(sanitized)) {
          this.bonesByName.set(sanitized, obj);
        }
      }
      if (obj instanceof THREE.SkinnedMesh && !this.baseSkeleton && obj.skeleton) {
        this.baseSkeleton = obj.skeleton;
      }
      if (obj instanceof THREE.SkinnedMesh && hostParent === root && obj.parent) {
        hostParent = obj.parent;
      }
      const regionId = regionMeshLookup.get(obj.name);
      if (regionId) {
        this.bodyRegionNodes.set(regionId, obj);
      }
    });

    return hostParent;
  }

  private mountSocketAsset(
    instance: InstantiatedModelAsset,
    socketName?: string
  ): THREE.Object3D[] {
    if (!socketName) {
      return [];
    }
    const socket = findRigNode(this.characterRoot, socketName);
    if (!socket) {
      return [];
    }
    instance.root.position.set(0, 0, 0);
    instance.root.rotation.set(0, 0, 0);
    instance.root.scale.set(1, 1, 1);
    socket.add(instance.root);
    return [instance.root];
  }

  private mountSkinnedAsset(instance: InstantiatedModelAsset): {
    attachedNodes: THREE.Object3D[];
    ownedSkeletons: THREE.Skeleton[];
  } {
    const skinnedMeshes: THREE.SkinnedMesh[] = [];
    instance.root.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        skinnedMeshes.push(obj);
      }
    });
    if (skinnedMeshes.length === 0) {
      return { attachedNodes: [], ownedSkeletons: [] };
    }

    const attached: THREE.Object3D[] = [];
    const ownedSkeletons: THREE.Skeleton[] = [];
    const replacedSkeletons = new Set<THREE.Skeleton>();
    for (const mesh of skinnedMeshes) {
      const mappedBones = this.resolveMappedBones(mesh.skeleton.bones);
      if (!mappedBones) {
        continue;
      }

      const prevSkeleton = mesh.skeleton;
      if (prevSkeleton) {
        replacedSkeletons.add(prevSkeleton);
      }

      const targetSkeleton = this.resolveTargetSkeleton(
        mappedBones,
        mesh.skeleton.boneInverses,
        ownedSkeletons
      );
      mesh.bind(targetSkeleton, mesh.bindMatrix.clone());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Attach directly alongside the base character skinned meshes so one mixer drives all.
      this.skeletonHostParent.add(mesh);
      attached.push(mesh);
    }

    for (const prev of replacedSkeletons) {
      if (prev !== this.baseSkeleton && !ownedSkeletons.includes(prev)) {
        prev.dispose();
      }
    }

    return { attachedNodes: attached, ownedSkeletons };
  }

  private resolveMappedBones(bones: readonly THREE.Bone[]): THREE.Bone[] | null {
    const mappedBones: THREE.Bone[] = [];
    for (const bone of bones) {
      const liveBone = this.bonesByName.get(bone.name);
      if (!liveBone) {
        return null;
      }
      mappedBones.push(liveBone);
    }
    return mappedBones;
  }

  private resolveTargetSkeleton(
    mappedBones: THREE.Bone[],
    sourceInverses: readonly THREE.Matrix4[],
    ownedSkeletons: THREE.Skeleton[]
  ): THREE.Skeleton {
    if (
      this.baseSkeleton &&
      skeletonMatchesBonesAndInverses(this.baseSkeleton, mappedBones, sourceInverses)
    ) {
      return this.baseSkeleton;
    }
    const existingOwned = ownedSkeletons.find((candidate) =>
      skeletonMatchesBonesAndInverses(candidate, mappedBones, sourceInverses)
    );
    if (existingOwned) {
      return existingOwned;
    }
    const boneInverses = sourceInverses.map((inv) => inv.clone());
    const sharedSkeleton = new THREE.Skeleton(mappedBones, boneInverses);
    ownedSkeletons.push(sharedSkeleton);
    return sharedSkeleton;
  }

  private removeSlot(slot: EquipmentSlotId): void {
    if (slot === 'offHand') {
      this.disposeBowDrawRig();
    }
    const existing = this.mountedSlots.get(slot);
    if (!existing) {
      return;
    }
    for (const node of existing.attachedNodes) {
      disposeOwnedMaterials(node);
      node.parent?.remove(node);
    }
    for (const skeleton of existing.ownedSkeletons) {
      if (skeleton !== this.baseSkeleton) {
        skeleton.dispose();
      }
    }
    existing.instance.dispose();
    this.mountedSlots.delete(slot);
  }

  private setupBowDrawRig(assetKey: string, bowRoot: THREE.Object3D): void {
    this.disposeBowDrawRig();
    const weaponVfx = getWeaponDefinition(assetKey)?.vfx;
    this.bowDrawController = BowDrawRigController.create(
      this.characterRoot,
      bowRoot,
      weaponVfx
    );
  }

  private disposeBowDrawRig(): void {
    this.bowDrawController?.dispose();
    this.bowDrawController = null;
  }

  private recomputeVisibility(): void {
    const hiddenRegions = new Set<CharacterBodyRegion>();
    const hiddenSlots = new Set<EquipmentSlotId>();

    for (const entry of this.mountedSlots.values()) {
      for (const region of entry.hidesBodyRegions) {
        hiddenRegions.add(region);
      }
      for (const occludedSlot of entry.hidesSlots) {
        hiddenSlots.add(occludedSlot);
      }
    }

    for (const [region, node] of this.bodyRegionNodes) {
      node.visible = !hiddenRegions.has(region);
    }

    for (const [slot, entry] of this.mountedSlots) {
      const isVisible = !hiddenSlots.has(slot);
      for (const node of entry.attachedNodes) {
        node.visible = isVisible;
      }
    }
  }
}
