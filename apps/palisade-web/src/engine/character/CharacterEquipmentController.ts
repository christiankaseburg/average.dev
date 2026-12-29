import * as THREE from 'three';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  getAssetDefinition,
  type CharacterBodyRegion,
  type EquipmentSlotId,
  type ModelInstanceOverrides,
} from '@average.dev/palisade-shared';
import { applyModelOverrides } from '../../assets/modelOverrides';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';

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

interface BowDrawRig {
  bowRoot: THREE.Object3D;
  staticString: THREE.Object3D | null;
  topLocal: THREE.Vector3;
  midLocal: THREE.Vector3;
  bottomLocal: THREE.Vector3;
  restLocal: THREE.Vector3;
  group: THREE.Group;
  upperSeg: THREE.Mesh;
  lowerSeg: THREE.Mesh;
  arrowGroup: THREE.Group;
  ownedGeometries: THREE.BufferGeometry[];
  ownedMaterials: THREE.Material[];
}

const BOW_DRAW_START = 0.18;
const BOW_FULL_DRAW = 0.58;
const BOW_RELEASE = 0.76;
const BOW_TWANG_END = 0.88;
const BOW_ARROW_SHOW = 0.14;
const BOW_MAX_PULL_METERS = 0.54;
const BOW_DEFAULT_PULL_METERS = 0.44;
const UP_AXIS = new THREE.Vector3(0, 1, 0);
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

function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) {
    return x >= edge1 ? 1 : 0;
  }
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Looks up a socket or rig node by exact name, falling back to Three.js's
 * PropertyBinding.sanitizeNodeName() form because GLTFLoader strips `.` and `:`
 * (e.g. `HandSocket.R` -> `HandSocketR`, `mixamorig:Head` -> `mixamorigHead`).
 */
export function findRigNode(
  root: THREE.Object3D,
  name: string
): THREE.Object3D | undefined {
  const exact = root.getObjectByName(name);
  if (exact) {
    return exact;
  }
  const sanitized = THREE.PropertyBinding.sanitizeNodeName(name);
  if (sanitized !== name) {
    return root.getObjectByName(sanitized);
  }
  return undefined;
}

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
  private bowDrawRig: BowDrawRig | null = null;
  private bowDrawWeight = 0;
  private readonly scratchA = new THREE.Vector3();
  private readonly scratchB = new THREE.Vector3();
  private readonly scratchC = new THREE.Vector3();
  private readonly scratchD = new THREE.Vector3();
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

  getHiddenBodyRegions(): CharacterBodyRegion[] {
    const hidden = new Set<CharacterBodyRegion>();
    for (const entry of this.mountedSlots.values()) {
      for (const region of entry.hidesBodyRegions) {
        hidden.add(region);
      }
    }
    return Array.from(hidden);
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
      this.setupBowDrawRig(instance.root);
    }
    this.recomputeVisibility();
    return true;
  }

  getBowDrawWeight(): number {
    return this.bowDrawWeight;
  }

  /**
   * Drives dynamic bowstring pull-back, damped release twang, and nocked arrow
   * visibility synchronized with `Attack_Bow_Shot` normalized progress (0..1).
   */
  updateBowDraw(normalizedProgress: number, active: boolean): void {
    const rig = this.bowDrawRig;
    if (!rig || this.disposed) {
      this.bowDrawWeight = 0;
      return;
    }

    const p = Math.max(0, Math.min(1, normalizedProgress));
    if (!active || p < BOW_ARROW_SHOW || p >= BOW_TWANG_END) {
      this.bowDrawWeight = 0;
      if (rig.staticString) {
        rig.staticString.visible = true;
      }
      rig.group.visible = false;
      rig.arrowGroup.visible = false;
      return;
    }

    const isDrawing = p < BOW_RELEASE;
    let drawWeight = 0;
    let twangOffset = 0;
    if (p < BOW_DRAW_START) {
      drawWeight = 0;
    } else if (p < BOW_FULL_DRAW) {
      drawWeight = smoothstep01(BOW_DRAW_START, BOW_FULL_DRAW, p);
    } else if (p < BOW_RELEASE) {
      drawWeight = 1;
    } else {
      const u = (p - BOW_RELEASE) / Math.max(0.001, BOW_TWANG_END - BOW_RELEASE);
      twangOffset = Math.sin(u * Math.PI * 3) * (1 - u) * 0.08;
    }
    this.bowDrawWeight = drawWeight;

    // Show dynamic string whenever drawing or twanging
    const showDynamicString = drawWeight > 0.001 || Math.abs(twangOffset) > 0.001;
    if (rig.staticString) {
      rig.staticString.visible = !showDynamicString;
    }
    rig.group.visible = true;
    rig.upperSeg.visible = showDynamicString;
    rig.lowerSeg.visible = showDynamicString;

    // Compute nock position in bow-local space
    const drawDir = this.scratchA.copy(rig.midLocal).sub(rig.restLocal);
    if (drawDir.lengthSq() < 1e-6) {
      drawDir.set(0, 0, -1);
    } else {
      drawDir.normalize();
    }

    const nock = this.scratchB.copy(rig.midLocal);
    if (isDrawing && drawWeight > 0) {
      const handR = findRigNode(this.characterRoot, 'HandSocket.R');
      if (handR) {
        this.characterRoot.updateMatrixWorld(true);
        handR.getWorldPosition(this.scratchC);
        rig.bowRoot.worldToLocal(this.scratchC);
        const pull = this.scratchD.copy(this.scratchC).sub(rig.midLocal);
        const pullLen = pull.length();
        if (pullLen > BOW_MAX_PULL_METERS) {
          pull.multiplyScalar(BOW_MAX_PULL_METERS / pullLen);
        }
        nock.copy(rig.midLocal).addScaledVector(pull, drawWeight);
      } else {
        nock.addScaledVector(drawDir, BOW_DEFAULT_PULL_METERS * drawWeight);
      }
    } else if (Math.abs(twangOffset) > 0.0005) {
      nock.addScaledVector(drawDir, twangOffset);
    }

    if (showDynamicString) {
      this.positionSegment(rig.upperSeg, rig.topLocal, nock);
      this.positionSegment(rig.lowerSeg, nock, rig.bottomLocal);
    }

    rig.arrowGroup.visible = isDrawing;
    if (isDrawing) {
      const arrowDir = this.scratchC.copy(rig.restLocal).sub(nock);
      if (arrowDir.lengthSq() > 1e-6) {
        arrowDir.normalize();
        rig.arrowGroup.position.copy(nock);
        rig.arrowGroup.quaternion.setFromUnitVectors(UP_AXIS, arrowDir);
      }
    }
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

  clearAll(): void {
    for (const slot of Array.from(this.mountedSlots.keys())) {
      this.removeSlot(slot);
    }
    this.recomputeVisibility();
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

  private setupBowDrawRig(bowRoot: THREE.Object3D): void {
    this.disposeBowDrawRig();
    const topNode = findRigNode(bowRoot, 'BowStringTop');
    const midNode = findRigNode(bowRoot, 'BowStringMid');
    const botNode = findRigNode(bowRoot, 'BowStringBottom');
    if (!topNode || !midNode || !botNode) {
      return;
    }
    const restNode = findRigNode(bowRoot, 'BowArrowRest');
    const staticString = findRigNode(bowRoot, 'Weapon_Bow_String') ?? null;

    const stringGeom = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 6);
    const stringMat = new THREE.MeshStandardMaterial({
      color: '#DDD4C4',
      roughness: 0.85,
      metalness: 0,
    });
    const upperSeg = new THREE.Mesh(stringGeom, stringMat);
    const lowerSeg = new THREE.Mesh(stringGeom, stringMat);
    upperSeg.name = 'BowDynamicStringUpper';
    lowerSeg.name = 'BowDynamicStringLower';

    // Build lightweight nocked arrow oriented along +Y (origin at nock)
    const arrowGroup = new THREE.Group();
    arrowGroup.name = 'BowNockedArrow';
    const shaftGeom = new THREE.CylinderGeometry(0.006, 0.006, 0.72, 6);
    const shaftMat = new THREE.MeshStandardMaterial({ color: '#7A5230', roughness: 0.8 });
    const shaft = new THREE.Mesh(shaftGeom, shaftMat);
    shaft.position.y = 0.36;

    const tipGeom = new THREE.ConeGeometry(0.016, 0.065, 6);
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#9EA6B0',
      roughness: 0.35,
      metalness: 0.75,
    });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    tip.position.y = 0.74;

    const fletchGeom = new THREE.BoxGeometry(0.055, 0.085, 0.004);
    const fletchMat = new THREE.MeshStandardMaterial({ color: '#9B2C2C', roughness: 0.9 });
    const fletch1 = new THREE.Mesh(fletchGeom, fletchMat);
    fletch1.position.y = 0.05;
    const fletch2 = new THREE.Mesh(fletchGeom, fletchMat);
    fletch2.position.y = 0.05;
    fletch2.rotation.y = Math.PI / 2;
    arrowGroup.add(shaft, tip, fletch1, fletch2);

    const group = new THREE.Group();
    group.name = 'BowDrawRig';
    group.visible = false;
    group.add(upperSeg, lowerSeg, arrowGroup);
    bowRoot.add(group);

    this.bowDrawRig = {
      bowRoot,
      staticString,
      topLocal: topNode.position.clone(),
      midLocal: midNode.position.clone(),
      bottomLocal: botNode.position.clone(),
      restLocal: restNode ? restNode.position.clone() : midNode.position.clone().add(new THREE.Vector3(0, 0.16, 0)),
      group,
      upperSeg,
      lowerSeg,
      arrowGroup,
      ownedGeometries: [stringGeom, shaftGeom, tipGeom, fletchGeom],
      ownedMaterials: [stringMat, shaftMat, tipMat, fletchMat],
    };
  }

  private disposeBowDrawRig(): void {
    const rig = this.bowDrawRig;
    if (!rig) {
      return;
    }
    this.bowDrawRig = null;
    this.bowDrawWeight = 0;
    if (rig.staticString) {
      rig.staticString.visible = true;
    }
    rig.group.parent?.remove(rig.group);
    for (const geom of rig.ownedGeometries) {
      geom.dispose();
    }
    for (const mat of rig.ownedMaterials) {
      mat.dispose();
    }
  }

  private positionSegment(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    const diff = this.scratchC.copy(to).sub(from);
    const len = diff.length();
    if (len < 1e-4) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.position.copy(from).addScaledVector(diff, 0.5);
    diff.divideScalar(len);
    mesh.quaternion.setFromUnitVectors(UP_AXIS, diff);
    mesh.scale.set(1, len, 1);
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
