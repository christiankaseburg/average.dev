import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createDefaultCharacterColors,
  createDefaultLoadout,
} from '@average.dev/barrowfolk-shared';
import {
  ACTIVE_CHARACTER_VARIANT,
  BOW_AIM_YAW_OFFSET,
  CHARACTER_MODEL_URL,
  GREEK_HEROIC_CHARACTER_MODEL_URL,
  applyCharacterAppearance,
  applyCharacterColors,
  createMatchedSkeleton,
  extractOrientedArrowGroup,
  extractStaticItemGroup,
  getAppearanceKey,
  getClipStartTime,
  getClipTimeScale,
  getItemMeshNames,
  isSlotRenderedForVariant,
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
    'Body Armor',
    'Legs Armor',
    'Quiver',
    'Shirt',
    'Pants',
    'Shoes',
    'Belt',
    'Sword',
    'Hatchet',
    'Pickaxe',
    'default_arrow',
  ];
  const map = new Map<string, { visible: boolean }>();
  for (const name of rawNames) {
    map.set(normalizeMeshName(name), { visible: false });
  }
  map.set('Bow_1', { visible: true });
  return map;
}

describe('characterAssets', () => {
  it('resolves GLTFLoader duplicate suffix Bow_1 cleanly', () => {
    expect(resolveCanonicalMeshName('Bow_1')).toBe('Bow');
    expect(resolveCanonicalMeshName('Bow')).toBe('Bow');
    expect(resolveCanonicalMeshName('Body Armor')).toBe('Body_Armor');
    expect(resolveCanonicalMeshName('Legs Armor')).toBe('Legs_Armor');
  });

  it('matches Three.js sanitized node names and toggles Quiver independently of Bow', () => {
    const meshMap = createSanitizedMeshMap();
    const equipment = createDefaultLoadout();
    equipment.bodyArmor = true;
    equipment.quiver = true;

    applyCharacterAppearance(meshMap, equipment, 'sword', 'sword', false, 'legacy');

    expect(meshMap.get('Base_Character')?.visible).toBe(true);
    expect(meshMap.get('Hair')?.visible).toBe(true);
    expect(meshMap.get('Shirt')?.visible).toBe(true);
    expect(meshMap.get('Body_Armor')?.visible).toBe(true);
    expect(meshMap.get('Legs_Armor')?.visible).toBe(false);
    expect(meshMap.get('Quiver')?.visible).toBe(true);
    expect(meshMap.get('Sword')?.visible).toBe(true);
    expect(meshMap.get('Bow_1')?.visible).toBe(false);
    expect(meshMap.get('default_arrow')?.visible).toBe(false);

    applyCharacterAppearance(meshMap, equipment, 'unarmed', 'idle', false, 'legacy');
    expect(meshMap.get('Sword')?.visible).toBe(false);
    expect(meshMap.get('Bow_1')?.visible).toBe(false);
    expect(meshMap.get('Quiver')?.visible).toBe(true);
  });

  it('shows Bow_1 without Quiver and renders default_arrow only when quiver is equipped during bow_draw', () => {
    const meshMap = createSanitizedMeshMap();
    const equipment = createDefaultLoadout();

    // Without quiver: Bow is visible, Quiver and nocked default_arrow stay hidden
    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_draw');
    expect(meshMap.get('Bow_1')?.visible).toBe(true);
    expect(meshMap.get('Quiver')?.visible).toBe(false);
    expect(meshMap.get('default_arrow')?.visible).toBe(false);

    // With quiver: Quiver is visible and default_arrow shows only on bow_draw
    equipment.quiver = true;
    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_draw');
    expect(meshMap.get('Bow_1')?.visible).toBe(true);
    expect(meshMap.get('Quiver')?.visible).toBe(true);
    expect(meshMap.get('default_arrow')?.visible).toBe(true);

    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_release');
    expect(meshMap.get('Bow_1')?.visible).toBe(true);
    expect(meshMap.get('default_arrow')?.visible).toBe(false);

    // Customization preview passes showReleaseArrow = true to show the arrow exiting.
    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_release', true);
    expect(meshMap.get('default_arrow')?.visible).toBe(true);

    applyCharacterAppearance(meshMap, equipment, 'bow', 'idle');
    expect(meshMap.get('default_arrow')?.visible).toBe(false);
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

  it('extracts multi-primitive Body_Armor group with all child meshes for pickups and thumbnails', () => {
    const scene = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'Body_Armor';
    const clothPrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.5, 0.2),
      new THREE.MeshBasicMaterial({ name: 'Outfit 1' })
    );
    clothPrim.name = 'Body_Armor_1';
    const platePrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.3, 0.25),
      new THREE.MeshBasicMaterial({ name: 'Outfit 1_Fixed' })
    );
    platePrim.name = 'Body_Armor_2';
    bodyGroup.add(clothPrim, platePrim);
    scene.add(bodyGroup);

    const group = extractStaticItemGroup(scene, scene, ['Body Armor'], 1.0);
    const inner = group.children[0];
    expect(inner).toBeDefined();
    expect(inner.children.length).toBe(1);
    const extractedGroup = inner.children[0] as THREE.Group;
    expect(extractedGroup.name).toBe('Body_Armor');
    expect(extractedGroup.children.length).toBe(2);
  });

  it('produces distinct appearance keys when weapon, armor, quiver, or bow draw changes', () => {
    const base = createDefaultLoadout();
    base.quiver = true;
    expect(getAppearanceKey(base, 'unarmed')).not.toBe(getAppearanceKey(base, 'sword'));
    expect(getAppearanceKey(base, 'bow', 'bow_draw')).not.toBe(
      getAppearanceKey(base, 'bow', 'bow_release')
    );
    base.bodyArmor = true;
    expect(getAppearanceKey(base, 'sword')).not.toBe(
      getAppearanceKey(createDefaultLoadout(), 'sword')
    );
  });

  it('resolves static pickup mesh names, thumbnail profiles, and fluid attack/bow scaling', () => {
    expect(getItemMeshNames({ kind: 'weapon', weapon: 'sword' })).toEqual(['Sword']);
    expect(getItemMeshNames({ kind: 'weapon', weapon: 'hatchet' })).toEqual(['Hatchet']);
    expect(getItemMeshNames({ kind: 'weapon', weapon: 'pickaxe' })).toEqual(['Pickaxe']);
    expect(getItemMeshNames({ kind: 'weapon', weapon: 'bow' })).toEqual(['Bow']);
    expect(getItemMeshNames({ kind: 'armor', slot: 'quiver' }, 'legacy')).toEqual(['Quiver']);
    expect(getItemMeshNames({ kind: 'armor', slot: 'bodyArmor' }, 'legacy')).toEqual(['Body Armor']);
    expect(getItemMeshNames({ kind: 'armor', slot: 'legArmor' }, 'legacy')).toEqual(['Legs Armor']);
    expect(getItemMeshNames({ kind: 'armor', slot: 'bodyArmor' }, 'greek_heroic')).toEqual([]);
    expect(getItemMeshNames({ kind: 'armor', slot: 'legArmor' }, 'greek_heroic')).toEqual([]);
    expect(getItemMeshNames({ kind: 'armor', slot: 'shirt' }, 'greek_heroic')).toEqual([]);
    expect(getItemMeshNames({ kind: 'armor', slot: 'quiver' }, 'greek_heroic')).toEqual(['Quiver']);
    expect(getThumbnailDisplayProfile('sword').rotation[1]).toBeCloseTo(1.57);
    expect(getThumbnailDisplayProfile('bow').rotation[0]).toBeCloseTo(1.68);
    expect(getThumbnailDisplayProfile('bodyArmor').zoom).toBeCloseTo(1.02);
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
    expect(getClipTimeScale('chop', 0.8)).toBeGreaterThan(1);
    expect(getClipTimeScale('mine', 0.867)).toBeGreaterThan(1);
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

  it('tints cloth primitives inside combined armor groups while keeping Outfit 1_Fixed plates untinted', () => {
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: '#ffffff' })
    );
    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'Body_Armor';
    const bodyClothMat = new THREE.MeshStandardMaterial({ name: 'Outfit 1', color: '#ffffff' });
    const bodyPlateMat = new THREE.MeshStandardMaterial({ name: 'Outfit 1_Fixed', color: '#d0d5dd' });
    bodyGroup.add(
      new THREE.Mesh(new THREE.BoxGeometry(), bodyClothMat),
      new THREE.Mesh(new THREE.BoxGeometry(), bodyPlateMat)
    );
    const legsGroup = new THREE.Group();
    legsGroup.name = 'Legs_Armor';
    const legClothMat = new THREE.MeshStandardMaterial({ name: 'Outfit 1', color: '#ffffff' });
    const kneePlateMat = new THREE.MeshStandardMaterial({ name: 'Outfit_1_Fixed', color: '#c4cbd4' });
    legsGroup.add(
      new THREE.Mesh(new THREE.BoxGeometry(), legClothMat),
      new THREE.Mesh(new THREE.BoxGeometry(), kneePlateMat)
    );
    const shirtMesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: '#ffffff' })
    );

    const meshMap = new Map<string, THREE.Object3D>([
      ['Base_Character', baseMesh],
      ['Body_Armor', bodyGroup],
      ['Legs_Armor', legsGroup],
      ['Shirt', shirtMesh],
    ]);

    const colors = createDefaultCharacterColors();
    colors.skin = '#a4734d';
    colors.slots.bodyArmor = '#7c8594';
    colors.slots.legArmor = '#b89463';
    colors.slots.shirt = '#5f7e60';

    applyCharacterColors(meshMap, colors);

    expect((baseMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('a4734d');
    expect(bodyClothMat.color.getHexString()).toBe('7c8594');
    expect(bodyPlateMat.color.getHexString()).toBe('d0d5dd');
    expect(legClothMat.color.getHexString()).toBe('b89463');
    expect(kneePlateMat.color.getHexString()).toBe('c4cbd4');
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
    const bodyArmorMat = new THREE.MeshStandardMaterial({
      name: 'Outfit 1',
      color: '#ffffff',
      metalness: 1.0,
    });

    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(), skinMat);
    const bodyArmorMesh = new THREE.Mesh(new THREE.BoxGeometry(), bodyArmorMat);

    const meshMap = new Map<string, THREE.Object3D>([
      ['Base_Character', baseMesh],
      ['Body_Armor', bodyArmorMesh],
    ]);

    const colors = createDefaultCharacterColors();
    colors.skin = '#a4734d';
    colors.slots.bodyArmor = '#7c8594';
    applyCharacterColors(meshMap, colors);

    expect(skinMat.metalness).toBe(0.8);
    expect(bodyArmorMat.metalness).toBeLessThanOrEqual(0.35);
    expect(bodyArmorMat.color.getHexString()).toBe('7c8594');

    const resetColors = createDefaultCharacterColors();
    applyCharacterColors(meshMap, resetColors);

    expect(bodyArmorMat.metalness).toBe(1.0);
    expect(bodyArmorMat.color.getHexString()).toBe('ffffff');
    expect(skinMat.metalness).toBe(0.8);
  });

  it('extracts and orients default_arrow mesh along +Z for flying projectiles', () => {
    const scene = new THREE.Group();
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0.05, 0.5, 0], 3)
    );
    const arrowMesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
    arrowMesh.name = 'default_arrow';
    scene.add(arrowMesh);

    const arrowGroup = extractOrientedArrowGroup(scene, 0.95);
    expect(arrowGroup.children.length).toBe(1);
    const box = new THREE.Box3().setFromObject(arrowGroup);
    const size = new THREE.Vector3();
    box.getSize(size);
    expect(size.z).toBeGreaterThan(size.y);
  });

  it('toggles Hatchet and Pickaxe meshes independently from Sword and Bow', () => {
    const meshMap = createSanitizedMeshMap();
    const equipment = createDefaultLoadout();

    applyCharacterAppearance(meshMap, equipment, 'hatchet', 'chop');
    expect(meshMap.get('Hatchet')?.visible).toBe(true);
    expect(meshMap.get('Pickaxe')?.visible).toBe(false);
    expect(meshMap.get('Sword')?.visible).toBe(false);
    expect(meshMap.get('Bow_1')?.visible).toBe(false);

    applyCharacterAppearance(meshMap, equipment, 'pickaxe', 'mine');
    expect(meshMap.get('Pickaxe')?.visible).toBe(true);
    expect(meshMap.get('Hatchet')?.visible).toBe(false);
    expect(meshMap.get('Sword')?.visible).toBe(false);
  });

  it('displays Hatchet during chop and Pickaxe during mine even when Sword is equipped', () => {
    const meshMap = createSanitizedMeshMap();
    const equipment = createDefaultLoadout();

    applyCharacterAppearance(meshMap, equipment, 'sword', 'chop');
    expect(meshMap.get('Hatchet')?.visible).toBe(true);
    expect(meshMap.get('Pickaxe')?.visible).toBe(false);
    expect(meshMap.get('Sword')?.visible).toBe(false);
    expect(getAppearanceKey(equipment, 'sword', 'chop')).toBe(
      getAppearanceKey(equipment, 'hatchet', 'chop')
    );

    applyCharacterAppearance(meshMap, equipment, 'sword', 'mine');
    expect(meshMap.get('Pickaxe')?.visible).toBe(true);
    expect(meshMap.get('Hatchet')?.visible).toBe(false);
    expect(meshMap.get('Sword')?.visible).toBe(false);
    expect(getAppearanceKey(equipment, 'sword', 'mine')).toBe(
      getAppearanceKey(equipment, 'pickaxe', 'mine')
    );
  });

  it('tints Hero_Skin on Base Character while keeping Hero_Loincloth untinted', () => {
    const skinMat = new THREE.MeshStandardMaterial({ name: 'Hero_Skin', color: '#ffffff' });
    const loinclothMat = new THREE.MeshStandardMaterial({
      name: 'Hero_Loincloth',
      color: '#ffffff',
    });
    const heroMesh = new THREE.Mesh(new THREE.BoxGeometry(), [skinMat, loinclothMat]);
    const meshMap = new Map<string, THREE.Object3D>([['Base_Character', heroMesh]]);

    const colors = createDefaultCharacterColors();
    colors.skin = '#a4734d';
    applyCharacterColors(meshMap, colors);

    expect(skinMat.color.getHexString()).toBe('a4734d');
    expect(loinclothMat.color.getHexString()).toBe('ffffff');
  });

  it('handles missing Hair and toggles helm, cape, bow, quiver, and default_arrow cleanly', () => {
    const meshMap = createSanitizedMeshMap();
    meshMap.delete('Hair');
    meshMap.set('Helm', { visible: false });
    meshMap.set('Cape', { visible: false });

    const equipment = createDefaultLoadout();
    equipment.helm = true;
    equipment.cape = true;
    equipment.quiver = true;

    applyCharacterAppearance(meshMap, equipment, 'bow', 'bow_draw');

    expect(meshMap.get('Base_Character')?.visible).toBe(true);
    expect(meshMap.get('Helm')?.visible).toBe(true);
    expect(meshMap.get('Cape')?.visible).toBe(true);
    expect(meshMap.get('Bow_1')?.visible).toBe(true);
    expect(meshMap.get('Quiver')?.visible).toBe(true);
    expect(meshMap.get('default_arrow')?.visible).toBe(true);
  });

  it('defaults to greek_heroic variant and hides legacy clothing & armor meshes', () => {
    expect(ACTIVE_CHARACTER_VARIANT).toBe('greek_heroic');
    expect(CHARACTER_MODEL_URL).toBe(GREEK_HEROIC_CHARACTER_MODEL_URL);
    expect(isSlotRenderedForVariant('bodyArmor', 'greek_heroic')).toBe(false);
    expect(isSlotRenderedForVariant('legArmor', 'greek_heroic')).toBe(false);
    expect(isSlotRenderedForVariant('shirt', 'greek_heroic')).toBe(false);
    expect(isSlotRenderedForVariant('pants', 'greek_heroic')).toBe(false);
    expect(isSlotRenderedForVariant('shoes', 'greek_heroic')).toBe(false);
    expect(isSlotRenderedForVariant('belt', 'greek_heroic')).toBe(false);
    expect(isSlotRenderedForVariant('quiver', 'greek_heroic')).toBe(true);
    expect(isSlotRenderedForVariant('helm', 'greek_heroic')).toBe(true);
    expect(isSlotRenderedForVariant('cape', 'greek_heroic')).toBe(true);

    const meshMap = createSanitizedMeshMap();
    meshMap.set('Helm', { visible: false });
    meshMap.set('Cape', { visible: false });

    const equipment = createDefaultLoadout();
    equipment.bodyArmor = true;
    equipment.legArmor = true;
    equipment.quiver = true;
    equipment.helm = true;
    equipment.cape = true;

    applyCharacterAppearance(meshMap, equipment, 'sword', 'sword', false, 'greek_heroic');

    expect(meshMap.get('Shirt')?.visible).toBe(false);
    expect(meshMap.get('Pants')?.visible).toBe(false);
    expect(meshMap.get('Shoes')?.visible).toBe(false);
    expect(meshMap.get('Belt')?.visible).toBe(false);
    expect(meshMap.get('Body_Armor')?.visible).toBe(false);
    expect(meshMap.get('Legs_Armor')?.visible).toBe(false);
    expect(meshMap.get('Quiver')?.visible).toBe(true);
    expect(meshMap.get('Helm')?.visible).toBe(true);
    expect(meshMap.get('Cape')?.visible).toBe(true);
    expect(meshMap.get('Sword')?.visible).toBe(true);
  });
});
