import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createDefaultCharacterColors,
  createDefaultLoadout,
} from '@average.dev/barrowfolk-shared';
import {
  BOW_AIM_YAW_OFFSET,
  applyCharacterAppearance,
  applyCharacterColors,
  createMatchedSkeleton,
  extractOrientedArrowGroup,
  extractStaticItemGroup,
  getAppearanceKey,
  getClipStartTime,
  getClipTimeScale,
  getItemMeshNames,
  normalizeMeshName,
  normalizePixelsToGrayscaleTint,
  resolveCanonicalMeshName,
} from './characterAssets';
import {
  formatAllProfilesExport,
  formatSingleProfileExport,
  getThumbnailDisplayProfile,
} from './itemThumbnails';

function createSanitizedMeshMap(): Map<string, { visible: boolean }> {
  // Exact names produced by Three.js GLTFLoader sanitizeNodeName() + createUniqueName().
  // Note: Brow_Draw.glb has a bone named "Bow" AND a mesh named "Bow", so GLTFLoader
  // renames the SkinnedMesh to "Bow_1".
  const rawNames = [
    'Base Character',
    'Hair',
    'Hood',
    'Shirt',
    'Pants',
    'Shoes',
    'Belt',
    'Shoulder Armor',
    'Arm Armor',
    'Arm Guard',
    'Knee Guard',
    'Shin Cloth',
    'Shin Cloth 2',
    'Sword',
    'Arrow Box',
    'Arrow1',
    'Arrow3.001',
  ];
  const map = new Map<string, { visible: boolean }>();
  for (const name of rawNames) {
    map.set(normalizeMeshName(name), { visible: false });
  }
  map.set('Bow_1', { visible: true });
  return map;
}

describe('characterAssets', () => {
  it('resolves GLTFLoader duplicate suffix Bow_1 while preserving Shin_Cloth_2', () => {
    expect(resolveCanonicalMeshName('Bow_1')).toBe('Bow');
    expect(resolveCanonicalMeshName('Bow')).toBe('Bow');
    expect(resolveCanonicalMeshName('Shin Cloth 2')).toBe('Shin_Cloth_2');
    expect(resolveCanonicalMeshName('Shin_Cloth_2')).toBe('Shin_Cloth_2');
  });

  it('matches Three.js sanitized node names and hides Bow_1 when Sword or Unarmed is equipped', () => {
    const meshMap = createSanitizedMeshMap();
    const equipment = createDefaultLoadout();
    equipment.hood = true;
    equipment.armArmor = true;
    equipment.armGuard = true;
    equipment.shinCloth = true;

    applyCharacterAppearance(meshMap, equipment, 'sword', 'sword');

    expect(meshMap.get('Base_Character')?.visible).toBe(true);
    expect(meshMap.get('Hair')?.visible).toBe(true);
    expect(meshMap.get('Shirt')?.visible).toBe(true);
    expect(meshMap.get('Hood')?.visible).toBe(true);
    expect(meshMap.get('Arm_Armor')?.visible).toBe(true);
    expect(meshMap.get('Arm_Guard')?.visible).toBe(true);
    expect(meshMap.get('Shin_Cloth')?.visible).toBe(true);
    expect(meshMap.get('Shin_Cloth_2')?.visible).toBe(true);
    expect(meshMap.get('Shoulder_Armor')?.visible).toBe(false);
    expect(meshMap.get('Sword')?.visible).toBe(true);
    expect(meshMap.get('Bow_1')?.visible).toBe(false);
    expect(meshMap.get('Arrow_Box')?.visible).toBe(false);

    applyCharacterAppearance(meshMap, equipment, 'unarmed', 'idle');
    expect(meshMap.get('Sword')?.visible).toBe(false);
    expect(meshMap.get('Bow_1')?.visible).toBe(false);
  });

  it('shows Bow_1 and renders Arrow3001 only during bow_draw to prevent double arrows', () => {
    const meshMap = createSanitizedMeshMap();
    const equipment = createDefaultLoadout();

    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_draw');
    expect(meshMap.get('Bow_1')?.visible).toBe(true);
    expect(meshMap.get('Arrow_Box')?.visible).toBe(true);
    expect(meshMap.get('Arrow1')?.visible).toBe(true);
    expect(meshMap.get('Arrow3001')?.visible).toBe(true);

    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_release');
    expect(meshMap.get('Bow_1')?.visible).toBe(true);
    expect(meshMap.get('Arrow3001')?.visible).toBe(false);

    // Customization preview passes showReleaseArrow = true to show the arrow exiting.
    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_release', true);
    expect(meshMap.get('Arrow3001')?.visible).toBe(true);

    applyCharacterAppearance(meshMap, equipment, 'bow', 'idle');
    expect(meshMap.get('Arrow3001')?.visible).toBe(false);
  });

  it('extracts deduplicated Bow_1 mesh when requesting Bow for pickups or thumbnails', () => {
    const browDrawScene = new THREE.Group();
    const bowBone = new THREE.Object3D();
    bowBone.name = 'Bow';
    const bowMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.2, 1.5),
      new THREE.MeshBasicMaterial()
    );
    bowMesh.name = 'Bow_1';
    browDrawScene.add(bowBone, bowMesh);

    const swordScene = new THREE.Group();
    const group = extractStaticItemGroup(browDrawScene, swordScene, ['Bow'], 1.0);
    const inner = group.children[0];

    expect(inner).toBeDefined();
    expect(inner.children.length).toBe(1);
    expect(inner.children[0].name).toBe('Bow_1');
  });

  it('produces distinct appearance keys when weapon, armor, or bow draw changes', () => {
    const base = createDefaultLoadout();
    expect(getAppearanceKey(base, 'unarmed')).not.toBe(getAppearanceKey(base, 'sword'));
    expect(getAppearanceKey(base, 'bow', 'bow_draw')).not.toBe(
      getAppearanceKey(base, 'bow', 'bow_release')
    );
    base.hood = true;
    expect(getAppearanceKey(base, 'sword')).not.toBe(
      getAppearanceKey(createDefaultLoadout(), 'sword')
    );
  });

  it('resolves static pickup mesh names, thumbnail profiles, and fluid attack/bow scaling', () => {
    expect(getItemMeshNames({ kind: 'weapon', weapon: 'sword' })).toEqual(['Sword']);
    expect(getItemMeshNames({ kind: 'weapon', weapon: 'bow' })).toEqual(['Bow']);
    expect(getItemMeshNames({ kind: 'armor', slot: 'shinCloth' })).toEqual([
      'Shin Cloth',
      'Shin Cloth 2',
    ]);
    expect(getThumbnailDisplayProfile('sword').rotation[1]).toBeCloseTo(1.57);
    expect(getThumbnailDisplayProfile('bow').rotation[0]).toBeCloseTo(1.68);
    expect(getThumbnailDisplayProfile('hood').zoom).toBe(1);
    expect(BOW_AIM_YAW_OFFSET).toBeCloseTo(-1.0428);
    expect(formatSingleProfileExport('sword', { rotation: [0.1, 1.5, 0.7], zoom: 1.25 })).toBe(
      'sword: { rotation: [0.1, 1.5, 0.7], zoom: 1.25 },'
    );
    expect(formatAllProfilesExport({ sword: { rotation: [0.1, 1.5, 0.7], zoom: 1.25 } })).toContain(
      'bow: {'
    );
    expect(getClipStartTime('bow_release', 2.167)).toBe(1.45);
    expect(getClipStartTime('idle', 2.2)).toBe(0);
    expect(getClipTimeScale('punch', 1.9)).toBeGreaterThan(2);
    expect(getClipTimeScale('sword', 1.567)).toBeGreaterThan(1.5);
    expect(getClipTimeScale('bow_draw', 2.167)).toBeGreaterThan(3);
    expect(getClipTimeScale('bow_release', 2.167)).toBeGreaterThan(2);
    expect(getClipTimeScale('idle', 2.2)).toBe(1);
  });

  it('remaps reordered source skeleton bones by name onto the target rig bones', () => {
    const liveSpine = new THREE.Bone();
    liveSpine.name = 'spine';
    const livePelvis = new THREE.Bone();
    livePelvis.name = 'pelvis.L';
    const liveHead = new THREE.Bone();
    liveHead.name = 'head';

    const rootBoneMap = new Map<string, THREE.Bone>([
      ['spine', liveSpine],
      ['pelvis.L', livePelvis],
      ['head', liveHead],
    ]);

    const srcHead = new THREE.Bone();
    srcHead.name = 'head';
    const srcPelvis = new THREE.Bone();
    srcPelvis.name = 'pelvis.L';
    const srcSpine = new THREE.Bone();
    srcSpine.name = 'spine';

    const invHead = new THREE.Matrix4().makeTranslation(0, -1.5, 0);
    const invPelvis = new THREE.Matrix4().makeTranslation(-0.1, -0.9, 0);
    const invSpine = new THREE.Matrix4().makeTranslation(0, -1.0, 0);

    const srcSkeleton = new THREE.Skeleton(
      [srcHead, srcPelvis, srcSpine],
      [invHead, invPelvis, invSpine]
    );

    const matched = createMatchedSkeleton(srcSkeleton, rootBoneMap);
    expect(matched).not.toBeNull();
    expect(matched?.bones).toEqual([liveHead, livePelvis, liveSpine]);
    expect(matched?.boneInverses[0].equals(invHead)).toBe(true);
    expect(matched?.boneInverses[1].equals(invPelvis)).toBe(true);
    expect(matched?.boneInverses[2].equals(invSpine)).toBe(true);
  });

  it('tints skin and individual armor and clothing pieces independently', () => {
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: '#ffffff' })
    );
    const hoodMesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: '#ffffff' })
    );
    const shoulderMesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: '#ffffff' })
    );
    const shirtMesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: '#ffffff' })
    );

    const meshMap = new Map<string, THREE.Mesh>([
      ['Base_Character', baseMesh],
      ['Hood', hoodMesh],
      ['Shoulder_Armor', shoulderMesh],
      ['Shirt', shirtMesh],
    ]);

    const colors = createDefaultCharacterColors();
    colors.skin = '#a4734d';
    colors.slots.hood = '#7c8594';
    colors.slots.shoulderArmor = '#b89463';
    colors.slots.shirt = '#5f7e60';

    applyCharacterColors(meshMap, colors);

    expect((baseMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('a4734d');
    expect((hoodMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('7c8594');
    expect((shoulderMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('b89463');
    expect((shirtMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('5f7e60');
  });

  it('normalizes dark colored pixels to bright grayscale while preserving contrast and transparency', () => {
    // Pixels: dark olive midtone, darker seam, bright highlight, transparent pixel, near-black pixel
    const pixels = new Uint8ClampedArray([
      60, 62, 54, 255,
      20, 22, 18, 255,
      100, 96, 86, 255,
      120, 80, 40, 0,
      0, 0, 0, 255,
    ]);

    normalizePixelsToGrayscaleTint(pixels);

    // Non-zero opaque pixels become neutral grayscale (r === g === b)
    expect(pixels[0]).toBe(pixels[1]);
    expect(pixels[1]).toBe(pixels[2]);
    expect(pixels[4]).toBe(pixels[5]);
    expect(pixels[5]).toBe(pixels[6]);
    expect(pixels[8]).toBe(pixels[9]);
    expect(pixels[9]).toBe(pixels[10]);

    // Dark olive (lum ~60) is lifted substantially while keeping relative contrast
    expect(pixels[0]).toBeGreaterThan(150);
    expect(pixels[4]).toBeLessThan(pixels[0]);
    expect(pixels[8]).toBeGreaterThan(pixels[0]);

    // Transparent and near-black pixels remain unchanged
    expect(pixels[12]).toBe(120);
    expect(pixels[15]).toBe(0);
    expect(pixels[16]).toBe(0);
    expect(pixels[17]).toBe(0);
    expect(pixels[18]).toBe(0);
  });

  it('moderates armor metalness when tinted and restores original metalness on reset while leaving skin untouched', () => {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.8 });
    const hoodMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1.0 });

    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(), skinMat);
    const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(), hoodMat);

    const meshMap = new Map<string, THREE.Mesh>([
      ['Base_Character', baseMesh],
      ['Hood', hoodMesh],
    ]);

    const colors = createDefaultCharacterColors();
    colors.skin = '#a4734d';
    colors.slots.hood = '#7c8594';
    applyCharacterColors(meshMap, colors);

    expect(skinMat.metalness).toBe(0.8);
    expect(hoodMat.metalness).toBeLessThanOrEqual(0.35);
    expect(hoodMat.color.getHexString()).toBe('7c8594');

    const resetColors = createDefaultCharacterColors();
    applyCharacterColors(meshMap, resetColors);

    expect(hoodMat.metalness).toBe(1.0);
    expect(hoodMat.color.getHexString()).toBe('ffffff');
    expect(skinMat.metalness).toBe(0.8);
  });

  it('extracts and orients Arrow3001 mesh along +Z for flying projectiles', () => {
    const scene = new THREE.Group();
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0.05, 0.5, 0], 3)
    );
    const arrowMesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
    arrowMesh.name = 'Arrow3001';
    scene.add(arrowMesh);

    const arrowGroup = extractOrientedArrowGroup(scene, 0.95);
    expect(arrowGroup.children.length).toBe(1);
    const box = new THREE.Box3().setFromObject(arrowGroup);
    const size = new THREE.Vector3();
    box.getSize(size);
    expect(size.z).toBeGreaterThan(size.y);
  });
});
