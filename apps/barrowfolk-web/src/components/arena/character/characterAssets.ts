import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  ALL_EQUIPMENT_SLOTS,
  COMBAT_CONSTANTS,
  DEFAULT_COLOR_HEX,
  EQUIPMENT_MESH_MAP,
  WEAPON_DEFINITIONS,
  WEAPON_MESH_MAP,
  type ArenaItemSnapshot,
  type CharacterColorScheme,
  type EquipmentLoadout,
  type EquipmentSlot,
  type PlayerAction,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';

export type CharacterModelVariant = 'legacy' | 'greek_heroic';

export const LEGACY_CHARACTER_MODEL_URL = '/assets/models/Character.glb';
export const GREEK_HEROIC_CHARACTER_MODEL_URL =
  '/assets/models/character/GreekHeroicBaseCharacter.glb';

/**
 * Central switch controlling which character model bundle powers the live game,
 * customization screen, and default Dev Studio rig.
 */
export const ACTIVE_CHARACTER_VARIANT: CharacterModelVariant = 'greek_heroic';

export function getCharacterModelUrl(
  variant: CharacterModelVariant = ACTIVE_CHARACTER_VARIANT
): string {
  return variant === 'greek_heroic'
    ? GREEK_HEROIC_CHARACTER_MODEL_URL
    : LEGACY_CHARACTER_MODEL_URL;
}

export const CHARACTER_MODEL_URL = getCharacterModelUrl(ACTIVE_CHARACTER_VARIANT);

export const BASE_CHARACTER_MODEL_URL = CHARACTER_MODEL_URL;

/**
 * Slots whose current meshes belong exclusively to the legacy character body and
 * must not render when `greek_heroic` character mode is active.
 */
export const LEGACY_ONLY_EQUIPMENT_SLOTS: ReadonlySet<EquipmentSlot> = new Set([
  'bodyArmor',
  'legArmor',
  'shirt',
  'pants',
  'shoes',
  'belt',
]);

export function isSlotRenderedForVariant(
  slot: EquipmentSlot,
  variant: CharacterModelVariant = ACTIVE_CHARACTER_VARIANT
): boolean {
  if (variant === 'greek_heroic') {
    return !LEGACY_ONLY_EQUIPMENT_SLOTS.has(slot);
  }
  return true;
}

export const MODEL_URLS: Readonly<Record<PlayerAction, string>> = {
  idle: CHARACTER_MODEL_URL,
  run: CHARACTER_MODEL_URL,
  punch: CHARACTER_MODEL_URL,
  sword: CHARACTER_MODEL_URL,
  chop: CHARACTER_MODEL_URL,
  mine: CHARACTER_MODEL_URL,
  bow_draw: CHARACTER_MODEL_URL,
  bow_release: CHARACTER_MODEL_URL,
  death: CHARACTER_MODEL_URL,
};

export const ALL_MODEL_URLS: readonly string[] = [CHARACTER_MODEL_URL];

/**
 * Exact clip names inside the optimized GLB character bundles.
 */
export const ACTION_CLIP_NAME: Readonly<Record<PlayerAction, string>> = {
  idle: 'Idle',
  run: 'Run',
  punch: 'Punch',
  sword: 'Sword',
  chop: 'Chop',
  mine: 'Mine',
  bow_draw: 'Bow_Draw',
  bow_release: 'Bow_Release',
  death: 'Death',
};

const ACTION_TARGET_DURATION_SEC: Partial<Record<PlayerAction, number>> = {
  punch: WEAPON_DEFINITIONS.unarmed.attackDurationMs / 1000,
  sword: WEAPON_DEFINITIONS.sword.attackDurationMs / 1000,
  chop: WEAPON_DEFINITIONS.hatchet.attackDurationMs / 1000,
  mine: WEAPON_DEFINITIONS.pickaxe.attackDurationMs / 1000,
  bow_draw: COMBAT_CONSTANTS.BOW_MAX_CHARGE_MS / 1000,
  bow_release: 0.3,
};

/**
 * Leading static hold offset to skip before active motion begins.
 * Brow_Release.glb holds the full-draw pose from 0.00s to 1.467s before
 * the bowstring snaps forward at 1.500s.
 */
const ACTION_START_OFFSET_SEC: Partial<Record<PlayerAction, number>> = {
  bow_release: 1.45,
};

const ALWAYS_VISIBLE_MESHES: ReadonlySet<string> = new Set([
  'Base Character',
  'Hair',
]);

// Arrow mesh held in the bow hand during the draw pose.
// Hidden outside `bow_draw` during live matches so releasing fires only the single live arrow projectile.
const BOW_DRAWN_ARROW_MESH = 'default_arrow';

// In Brow_Draw.glb / Brow_Release.glb, the archer's sideways stance fires at
// +1.0428 rad (+59.7 deg) relative to character +Z. Adding this offset aligns the
// bow arm, nocked arrow, and release animation straight toward the player's aim yaw.
export const BOW_AIM_YAW_OFFSET = -1.0428;

const MAX_GRAYSCALE_TINT_SIZE = 1024;
const TINTED_MAX_METALNESS = 0.35;

const grayscaleTextureCache = new WeakMap<THREE.Texture, THREE.Texture>();

/**
 * Normalizes an RGBA pixel buffer into a bright luminance-preserving grayscale
 * map so multiplying `material.color` produces vivid, accurate tinting even
 * on dark colored source textures (such as `Outfit 1_Base_color`).
 */
export function normalizePixelsToGrayscaleTint(data: Uint8ClampedArray): void {
  const histogram = new Uint32Array(256);
  let sampleCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha === 0) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum <= 4) continue;
    histogram[Math.min(255, Math.round(lum))] += 1;
    sampleCount += 1;
  }

  let p90Lum = 180;
  if (sampleCount > 0) {
    const target = Math.ceil(sampleCount * 0.9);
    let cumulative = 0;
    for (let bin = 0; bin < 256; bin += 1) {
      cumulative += histogram[bin];
      if (cumulative >= target) {
        p90Lum = bin;
        break;
      }
    }
  }

  const refLum = Math.min(240, Math.max(40, p90Lum));

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha === 0) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum <= 2) continue;
    const norm = Math.min(1, lum / refLum);
    const gray = Math.round(255 * Math.min(1, 0.24 + 0.74 * Math.pow(norm, 0.65)));
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
  }
}

function getGrayscaleTintTexture(sourceMap: THREE.Texture): THREE.Texture | null {
  const cached = grayscaleTextureCache.get(sourceMap);
  if (cached) return cached;

  if (typeof document === 'undefined') return null;
  const rawImage = sourceMap.image as
    | { width?: number; height?: number }
    | null
    | undefined;
  if (!rawImage || typeof rawImage.width !== 'number' || typeof rawImage.height !== 'number') {
    return null;
  }

  const srcWidth = rawImage.width;
  const srcHeight = rawImage.height;
  if (srcWidth <= 0 || srcHeight <= 0) return null;

  const scale = Math.min(1, MAX_GRAYSCALE_TINT_SIZE / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(sourceMap.image as CanvasImageSource, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  normalizePixelsToGrayscaleTint(imageData.data);
  ctx.putImageData(imageData, 0, 0);

  const grayTexture = new THREE.CanvasTexture(canvas);
  grayTexture.flipY = sourceMap.flipY;
  grayTexture.colorSpace = sourceMap.colorSpace;
  grayTexture.wrapS = sourceMap.wrapS;
  grayTexture.wrapT = sourceMap.wrapT;
  grayTexture.repeat.copy(sourceMap.repeat);
  grayTexture.offset.copy(sourceMap.offset);
  grayTexture.rotation = sourceMap.rotation;
  grayTexture.center.copy(sourceMap.center);
  grayTexture.magFilter = sourceMap.magFilter;
  grayTexture.minFilter = sourceMap.minFilter;
  grayTexture.anisotropy = sourceMap.anisotropy;
  grayTexture.needsUpdate = true;

  grayscaleTextureCache.set(sourceMap, grayTexture);
  return grayTexture;
}

function cloneSingleMaterial(material: THREE.Material): THREE.Material {
  const cloned = material.clone();
  cloned.userData = {};
  return cloned;
}

function cloneMeshMaterial(
  material: THREE.Material | THREE.Material[]
): THREE.Material | THREE.Material[] {
  if (Array.isArray(material)) {
    return material.map(cloneSingleMaterial);
  }
  return cloneSingleMaterial(material);
}

function isFixedColorMaterial(mat: THREE.Material): boolean {
  return /outfit[\s_]+1[\s_]+fixed|hero[\s_]+loincloth/i.test(mat.name);
}

function isMultiPrimitiveMeshGroup(obj: THREE.Object3D): boolean {
  return (
    !(obj instanceof THREE.Mesh) &&
    obj.children.length > 0 &&
    obj.children.every((child) => child instanceof THREE.Mesh)
  );
}

function tintMesh(
  mesh: THREE.Mesh,
  hexColor: string,
  useGrayscaleTint = false
): void {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const isDefault = hexColor.toLowerCase() === DEFAULT_COLOR_HEX;

  for (const mat of materials) {
    // Keep fixed-color primitives (metal armor plates and Hero_Loincloth) untinted.
    if (isFixedColorMaterial(mat)) {
      continue;
    }
    if (useGrayscaleTint && mat instanceof THREE.MeshStandardMaterial) {
      if (!('originalMap' in mat.userData)) {
        mat.userData.originalMap = mat.map ?? null;
      }
      if (!('originalMetalness' in mat.userData)) {
        mat.userData.originalMetalness = mat.metalness;
      }

      const originalMap = mat.userData.originalMap as THREE.Texture | null;
      const originalMetalness = mat.userData.originalMetalness as number;

      if (isDefault) {
        if (mat.map !== originalMap) {
          mat.map = originalMap;
          mat.needsUpdate = true;
        }
        mat.metalness = originalMetalness;
        mat.color.set(DEFAULT_COLOR_HEX);
      } else {
        if (originalMap) {
          const grayMap = getGrayscaleTintTexture(originalMap);
          if (grayMap && mat.map !== grayMap) {
            mat.map = grayMap;
            mat.needsUpdate = true;
          }
        }
        mat.metalness = Math.min(originalMetalness, TINTED_MAX_METALNESS);
        mat.color.set(hexColor);
      }
    } else if ('color' in mat && mat.color instanceof THREE.Color) {
      mat.color.set(hexColor);
    }
  }
}

function tintObject(
  obj: THREE.Object3D | undefined,
  hexColor: string,
  useGrayscaleTint = false
): void {
  if (!obj) return;
  if (obj instanceof THREE.Mesh) {
    tintMesh(obj, hexColor, useGrayscaleTint);
    return;
  }
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      tintMesh(child, hexColor, useGrayscaleTint);
    }
  });
}

/**
 * Applies tint colors to cloned per-rig materials for skin and each
 * equipment slot while leaving `Outfit 1_Fixed` metal armor plates untinted.
 */
export function applyCharacterColors(
  meshByName: ReadonlyMap<string, THREE.Object3D>,
  colors: CharacterColorScheme
): void {
  tintObject(findMeshInMap(meshByName, 'Base Character'), colors.skin, false);

  for (const slot of ALL_EQUIPMENT_SLOTS) {
    const hex = colors.slots[slot] ?? DEFAULT_COLOR_HEX;
    for (const meshName of EQUIPMENT_MESH_MAP[slot]) {
      tintObject(findMeshInMap(meshByName, meshName), hex, true);
    }
  }
}

export interface UnifiedCharacterRig {
  root: THREE.Object3D;
  meshByName: Map<string, THREE.Object3D>;
}

/**
 * Normalizes glTF node names the exact way Three.js GLTFLoader does
 * (e.g. "Base Character" -> "Base_Character", "Body Armor" -> "Body_Armor").
 */
export function normalizeMeshName(name: string): string {
  return THREE.PropertyBinding.sanitizeNodeName(name);
}

const KNOWN_MESH_NAMES: ReadonlySet<string> = new Set([
  ...Array.from(ALWAYS_VISIBLE_MESHES, normalizeMeshName),
  ...Object.values(EQUIPMENT_MESH_MAP).flatMap((names) => names.map(normalizeMeshName)),
  ...Object.values(WEAPON_MESH_MAP).flatMap((names) => names.map(normalizeMeshName)),
]);

/**
 * Maps GLTFLoader deduplicated node suffixes (e.g. "Bow_1" when a bone already
 * claimed "Bow") back to their canonical known mesh name.
 */
export function resolveCanonicalMeshName(rawName: string): string {
  const norm = normalizeMeshName(rawName);
  if (KNOWN_MESH_NAMES.has(norm)) return norm;

  const base = norm.replace(/_\d+$/, '');
  if (base !== norm && KNOWN_MESH_NAMES.has(base)) {
    return base;
  }

  return norm;
}

function findMeshInMap<T>(
  meshByName: ReadonlyMap<string, T>,
  rawName: string
): T | undefined {
  const norm = normalizeMeshName(rawName);
  const direct =
    meshByName.get(rawName) ??
    meshByName.get(norm) ??
    meshByName.get(resolveCanonicalMeshName(rawName));
  if (direct !== undefined) return direct;

  const dedupedCandidate = `${norm}_1`;
  if (!KNOWN_MESH_NAMES.has(dedupedCandidate)) {
    return meshByName.get(dedupedCandidate);
  }
  return undefined;
}

/**
 * Returns the starting playback timestamp in seconds for clips that contain
 * a baked-in static hold before active motion begins.
 */
export function getClipStartTime(action: PlayerAction, clipDurationSec: number): number {
  const offset = ACTION_START_OFFSET_SEC[action];
  if (!offset || clipDurationSec <= 0) return 0;
  return Math.min(offset, Math.max(0, clipDurationSec - 0.1));
}

/**
 * Scales one-shot attack animation playback so the active swing, punch, draw, or
 * bow release completes fluidly inside the weapon's attack window.
 */
export function getClipTimeScale(action: PlayerAction, clipDurationSec: number): number {
  const targetDuration = ACTION_TARGET_DURATION_SEC[action];
  if (!targetDuration || clipDurationSec <= 0) return 1;
  const effectiveDuration = Math.max(
    0.05,
    clipDurationSec - getClipStartTime(action, clipDurationSec)
  );
  return Math.max(0.75, Math.min(5.0, effectiveDuration / targetDuration));
}

export function getItemMeshNames(
  item: Pick<ArenaItemSnapshot, 'kind' | 'weapon' | 'slot'>,
  variant: CharacterModelVariant = ACTIVE_CHARACTER_VARIANT
): readonly string[] {
  if (item.kind === 'weapon' && item.weapon) {
    // Ground Bow pickups render only the Bow mesh (excluding the nocked default_arrow).
    if (item.weapon === 'bow') {
      return ['Bow'];
    }
    return WEAPON_MESH_MAP[item.weapon];
  }
  if (item.kind === 'armor' && item.slot) {
    if (!isSlotRenderedForVariant(item.slot, variant)) {
      return [];
    }
    return EQUIPMENT_MESH_MAP[item.slot];
  }
  return [];
}

function cloneStaticMesh(obj: THREE.Mesh): THREE.Mesh {
  // Plain static Mesh renders at rest geometry without skinning bones.
  // Copy local transform so quantized meshes retain exact proportions/orientation.
  const staticMesh = new THREE.Mesh(obj.geometry, obj.material);
  staticMesh.name = obj.name;
  staticMesh.position.copy(obj.position);
  staticMesh.quaternion.copy(obj.quaternion);
  staticMesh.scale.copy(obj.scale);
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  return staticMesh;
}

/**
 * Extracts a standalone centered static 3D Group for a ground pickup item
 * or offscreen thumbnail directly from the loaded GLB character scenes.
 * Supports both standalone `THREE.Mesh` nodes and multi-primitive `THREE.Group`
 * nodes (such as combined `Body_Armor` and `Legs_Armor`).
 */
export function extractStaticItemGroup(
  browDrawScene: THREE.Object3D,
  swordScene: THREE.Object3D,
  meshNames: readonly string[],
  targetSize = 0.9
): THREE.Group {
  const wantedNormalized = new Set(meshNames.map(resolveCanonicalMeshName));
  const inner = new THREE.Group();
  const seenNormalized = new Set<string>();

  const collectFrom = (source: THREE.Object3D): void => {
    source.traverse((obj) => {
      const canonical = resolveCanonicalMeshName(obj.name);
      if (!wantedNormalized.has(canonical) || seenNormalized.has(canonical)) return;

      if (isMultiPrimitiveMeshGroup(obj)) {
        seenNormalized.add(canonical);
        const subGroup = new THREE.Group();
        subGroup.name = obj.name;
        subGroup.position.copy(obj.position);
        subGroup.quaternion.copy(obj.quaternion);
        subGroup.scale.copy(obj.scale);
        for (const child of obj.children) {
          if (child instanceof THREE.Mesh) {
            subGroup.add(cloneStaticMesh(child));
          }
        }
        inner.add(subGroup);
        return;
      }

      if (!(obj instanceof THREE.Mesh)) return;
      seenNormalized.add(canonical);
      inner.add(cloneStaticMesh(obj));
    });
  };

  collectFrom(swordScene);
  if (browDrawScene !== swordScene) {
    collectFrom(browDrawScene);
  }

  const wrapper = new THREE.Group();
  wrapper.add(inner);

  if (inner.children.length === 0) {
    return wrapper;
  }

  // Center X/Z around origin and sit bottom at y = 0, then normalize max extent.
  const box = new THREE.Box3().setFromObject(inner);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  inner.position.set(-center.x, -box.min.y, -center.z);

  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  const scale = targetSize / maxDim;
  wrapper.scale.setScalar(scale);

  return wrapper;
}

/**
 * Extracts the real Blender default_arrow mesh centered at origin with its
 * arrowhead tip rotated to point straight along +Z for flying projectiles.
 */
export function extractOrientedArrowGroup(
  browDrawScene: THREE.Object3D,
  targetLength = 0.95
): THREE.Group {
  const arrowNorm = resolveCanonicalMeshName(BOW_DRAWN_ARROW_MESH);
  let sourceMesh: THREE.Mesh | null = null;
  browDrawScene.traverse((obj) => {
    if (sourceMesh || !(obj instanceof THREE.Mesh)) return;
    if (resolveCanonicalMeshName(obj.name) === arrowNorm) {
      sourceMesh = obj;
    }
  });

  const wrapper = new THREE.Group();
  if (!sourceMesh) return wrapper;

  const src = sourceMesh as THREE.Mesh;
  const staticArrow = new THREE.Mesh(src.geometry, src.material);
  staticArrow.name = src.name;
  staticArrow.position.copy(src.position);
  staticArrow.quaternion.copy(src.quaternion);
  staticArrow.scale.copy(src.scale);
  staticArrow.castShadow = true;
  staticArrow.receiveShadow = true;

  // Estimate shaft direction from fletching (maxY) toward arrowhead tip (minY).
  const tipDir = new THREE.Vector3(-0.278, -0.941, -0.195).normalize();
  const posAttr = src.geometry.getAttribute('position');
  if (posAttr && posAttr.count > 1) {
    const minP = new THREE.Vector3(0, Infinity, 0);
    const maxP = new THREE.Vector3(0, -Infinity, 0);
    for (let i = 0; i < posAttr.count; i += 1) {
      const y = posAttr.getY(i);
      if (y < minP.y) minP.set(posAttr.getX(i), y, posAttr.getZ(i));
      if (y > maxP.y) maxP.set(posAttr.getX(i), y, posAttr.getZ(i));
    }
    const delta = minP.sub(maxP);
    if (delta.lengthSq() > 1e-6) {
      tipDir.copy(delta.normalize());
    }
  }

  const inner = new THREE.Group();
  inner.add(staticArrow);
  inner.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(inner);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  staticArrow.position.sub(center);

  const pivot = new THREE.Group();
  pivot.add(inner);
  pivot.quaternion.setFromUnitVectors(tipDir, new THREE.Vector3(0, 0, 1));

  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  pivot.scale.setScalar(targetLength / maxDim);
  wrapper.add(pivot);
  return wrapper;
}

/**
 * Builds a Skeleton whose bones array matches `srcSkeleton.bones` in exact
 * index order while referencing the live animated `THREE.Bone` instances on
 * the target rig. This prevents scrambled mesh skinning when two GLB exports
 * list identical bones in different `skin.joints` orders.
 */
export function createMatchedSkeleton(
  srcSkeleton: THREE.Skeleton,
  rootBoneByName: ReadonlyMap<string, THREE.Bone>
): THREE.Skeleton | null {
  const mappedBones: THREE.Bone[] = [];
  for (const bone of srcSkeleton.bones) {
    const targetBone =
      rootBoneByName.get(bone.name) ??
      rootBoneByName.get(normalizeMeshName(bone.name));
    if (!targetBone) return null;
    mappedBones.push(targetBone);
  }
  const clonedInverses = srcSkeleton.boneInverses.map((inv) => inv.clone());
  return new THREE.Skeleton(mappedBones, clonedInverses);
}

/**
 * Builds a single skinned character rig with cloned per-instance materials so
 * color tinting never leaks across players. Supports the unified optimized
 * `Character.glb` (passing one scene) as well as legacy separate Sword /
 * BaseCharacter scenes when distinct objects are supplied.
 */
export function buildUnifiedCharacterRig(
  browDrawScene: THREE.Object3D,
  swordScene?: THREE.Object3D,
  baseCharacterScene?: THREE.Object3D
): UnifiedCharacterRig {
  const root = cloneSkinned(browDrawScene);

  const rigNodeName = normalizeMeshName('Character_RIG');
  const baseCharName = normalizeMeshName('Base Character');
  const swordNormName = normalizeMeshName('Sword');

  let rigNode: THREE.Object3D | null = null;
  let baseSkeleton: THREE.Skeleton | null = null;
  let fallbackSkeleton: THREE.Skeleton | null = null;
  const meshByName = new Map<string, THREE.Object3D>();
  const rootBoneByName = new Map<string, THREE.Bone>();

  const registerMeshObject = (obj: THREE.Object3D): void => {
    const normName = normalizeMeshName(obj.name);
    const canonical = resolveCanonicalMeshName(obj.name);
    meshByName.set(obj.name, obj);
    meshByName.set(normName, obj);
    if (!meshByName.has(canonical)) {
      meshByName.set(canonical, obj);
    }
  };

  root.traverse((obj) => {
    const normName = normalizeMeshName(obj.name);
    if (normName === rigNodeName && !rigNode) {
      rigNode = obj;
    }
    if (obj instanceof THREE.Bone) {
      rootBoneByName.set(obj.name, obj);
      rootBoneByName.set(normName, obj);
    }
    if (isMultiPrimitiveMeshGroup(obj)) {
      registerMeshObject(obj);
    }
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      // Clone material per rig instance so color tinting never leaks across players or GLTF cache.
      obj.material = cloneMeshMaterial(obj.material);
      if (!obj.parent || !isMultiPrimitiveMeshGroup(obj.parent)) {
        registerMeshObject(obj);
      }

      if (obj instanceof THREE.SkinnedMesh) {
        obj.frustumCulled = false;
        if (!fallbackSkeleton) {
          fallbackSkeleton = obj.skeleton;
        }
        if (normName === baseCharName) {
          baseSkeleton = obj.skeleton;
        }
      }
    }
  });

  const targetSkeleton = baseSkeleton ?? fallbackSkeleton;

  if (targetSkeleton) {
    for (const bone of (targetSkeleton as THREE.Skeleton).bones) {
      if (!rootBoneByName.has(bone.name)) {
        rootBoneByName.set(bone.name, bone);
      }
      const normBone = normalizeMeshName(bone.name);
      if (!rootBoneByName.has(normBone)) {
        rootBoneByName.set(normBone, bone);
      }
    }
  }

  if (
    rigNode &&
    targetSkeleton &&
    swordScene &&
    swordScene !== browDrawScene &&
    !findMeshInMap(meshByName, 'Sword')
  ) {
    let swordSource: THREE.SkinnedMesh | null = null;
    swordScene.traverse((obj) => {
      if (
        normalizeMeshName(obj.name) === swordNormName &&
        obj instanceof THREE.SkinnedMesh
      ) {
        swordSource = obj;
      }
    });

    if (swordSource) {
      const src = swordSource as THREE.SkinnedMesh;
      const matchedSkeleton =
        createMatchedSkeleton(src.skeleton, rootBoneByName) ?? targetSkeleton;
      const clonedSword = new THREE.SkinnedMesh(
        src.geometry,
        cloneMeshMaterial(src.material)
      );
      clonedSword.name = 'Sword';
      clonedSword.bindMode = src.bindMode;
      clonedSword.castShadow = true;
      clonedSword.receiveShadow = true;
      clonedSword.frustumCulled = false;
      clonedSword.bind(matchedSkeleton, src.bindMatrix.clone());
      (rigNode as THREE.Object3D).add(clonedSword);
      meshByName.set('Sword', clonedSword);
      meshByName.set(swordNormName, clonedSword);
    }
  }

  // Replace the masked Base Character mesh with the full-body unmasked mesh
  // bound by bone name to the exact same live skeleton (keeping Brow_Draw's original animations intact).
  if (
    rigNode &&
    targetSkeleton &&
    baseCharacterScene &&
    baseCharacterScene !== browDrawScene
  ) {
    let baseSource: THREE.SkinnedMesh | null = null;
    baseCharacterScene.traverse((obj) => {
      if (
        normalizeMeshName(obj.name) === baseCharName &&
        obj instanceof THREE.SkinnedMesh
      ) {
        baseSource = obj;
      }
    });

    if (baseSource) {
      const prevBase = findMeshInMap(meshByName, 'Base Character');
      if (prevBase && prevBase.parent) {
        prevBase.visible = false;
        prevBase.parent.remove(prevBase);
      }

      const src = baseSource as THREE.SkinnedMesh;
      const matchedSkeleton =
        createMatchedSkeleton(src.skeleton, rootBoneByName) ?? targetSkeleton;
      const clonedBase = new THREE.SkinnedMesh(
        src.geometry,
        cloneMeshMaterial(src.material)
      );
      clonedBase.name = 'Base Character';
      clonedBase.bindMode = src.bindMode;
      clonedBase.castShadow = true;
      clonedBase.receiveShadow = true;
      clonedBase.frustumCulled = false;
      clonedBase.bind(matchedSkeleton, src.bindMatrix.clone());
      (rigNode as THREE.Object3D).add(clonedBase);
      meshByName.set('Base Character', clonedBase);
      meshByName.set(baseCharName, clonedBase);
    }
  }

  return { root, meshByName };
}

export function resolveVisualWeapon(
  weapon: WeaponType,
  action: PlayerAction
): WeaponType {
  if (action === 'chop') return 'hatchet';
  if (action === 'mine') return 'pickaxe';
  return weapon;
}

export function applyCharacterAppearance(
  meshByName: ReadonlyMap<string, Pick<THREE.Object3D, 'visible'>>,
  equipment: EquipmentLoadout,
  weapon: WeaponType,
  action: PlayerAction = 'idle',
  showReleaseArrow = false,
  variant: CharacterModelVariant = ACTIVE_CHARACTER_VARIANT
): void {
  for (const name of ALWAYS_VISIBLE_MESHES) {
    const mesh = findMeshInMap(meshByName, name);
    if (mesh) mesh.visible = true;
  }

  for (const slot of ALL_EQUIPMENT_SLOTS) {
    const isVisible =
      Boolean(equipment[slot]) && isSlotRenderedForVariant(slot, variant);
    for (const meshName of EQUIPMENT_MESH_MAP[slot]) {
      const mesh = findMeshInMap(meshByName, meshName);
      if (mesh) mesh.visible = isVisible;
    }
  }

  const effectiveWeapon = resolveVisualWeapon(weapon, action);
  const weaponKeys = Object.keys(WEAPON_MESH_MAP) as WeaponType[];
  for (const key of weaponKeys) {
    const isEquipped = key === effectiveWeapon;
    for (const meshName of WEAPON_MESH_MAP[key]) {
      const mesh = findMeshInMap(meshByName, meshName);
      if (!mesh) continue;

      if (key === 'bow' && meshName === BOW_DRAWN_ARROW_MESH) {
        mesh.visible =
          isEquipped &&
          Boolean(equipment.quiver) &&
          (action === 'bow_draw' || (showReleaseArrow && action === 'bow_release'));
      } else {
        mesh.visible = isEquipped;
      }
    }
  }
}

export function getAppearanceKey(
  equipment: EquipmentLoadout,
  weapon: WeaponType,
  action: PlayerAction = 'idle'
): string {
  let mask = '';
  for (const slot of ALL_EQUIPMENT_SLOTS) {
    mask += equipment[slot] ? '1' : '0';
  }
  const effectiveWeapon = resolveVisualWeapon(weapon, action);
  const arrowFlag =
    effectiveWeapon === 'bow' && equipment.quiver && action === 'bow_draw'
      ? 'D'
      : 'N';
  return `${effectiveWeapon}:${arrowFlag}:${mask}`;
}
