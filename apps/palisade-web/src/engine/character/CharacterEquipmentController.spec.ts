import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { CharacterEquipmentController } from './CharacterEquipmentController';

function createCharacterRig() {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.name = 'SmartRigArmature';

  const hips = new THREE.Bone();
  hips.name = 'mixamorig:Hips';
  const spine2 = new THREE.Bone();
  spine2.name = 'mixamorig:Spine2';
  const head = new THREE.Bone();
  head.name = 'mixamorig:Head';
  const rightHand = new THREE.Bone();
  rightHand.name = 'mixamorig:RightHand';
  hips.add(spine2);
  spine2.add(head, rightHand);
  armature.add(hips);

  const hairSocket = new THREE.Object3D();
  hairSocket.name = 'HairSocket';
  head.add(hairSocket);

  const moustacheSocket = new THREE.Object3D();
  moustacheSocket.name = 'FacialHairSocket';
  head.add(moustacheSocket);

  const helmSocket = new THREE.Object3D();
  helmSocket.name = 'HelmSocket';
  head.add(helmSocket);

  const handSocketR = new THREE.Object3D();
  handSocketR.name = 'HandSocket.R';
  rightHand.add(handSocketR);

  const regionNames = [
    'BaseCharacter_Head',
    'BaseCharacter_Torso',
    'BaseCharacter_Hands',
    'BaseCharacter_Pelvis',
    'BaseCharacter_Legs_Default',
    'BaseCharacter_UpperLegs',
    'BaseCharacter_Feet',
  ];
  const skeleton = new THREE.Skeleton([hips, spine2, head, rightHand]);
  for (const name of regionNames) {
    const geom = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const mesh = new THREE.SkinnedMesh(
      geom,
      new THREE.MeshStandardMaterial({ name: 'Character_Skin', color: '#DCAA82' })
    );
    mesh.name = name;
    mesh.bind(skeleton);
    armature.add(mesh);
  }

  root.add(armature);
  return { root, armature, skeleton, bones: { hips, spine2, head, rightHand } };
}

function createRigidItem(key: string, materialName = 'Character_Hair'): InstantiatedModelAsset {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.2, 0.2),
    new THREE.MeshStandardMaterial({ name: materialName, color: '#3B281E' })
  );
  root.add(mesh);
  return {
    key,
    category: 'item',
    root,
    clips: [],
    clipNames: [],
    boundingBox: new THREE.Box3(),
    dispose: vi.fn(),
  };
}

function createSkinnedArmor(key: string): InstantiatedModelAsset {
  const root = new THREE.Group();
  const dummyHips = new THREE.Bone();
  dummyHips.name = 'mixamorig:Hips';
  const dummySpine = new THREE.Bone();
  dummySpine.name = 'mixamorig:Spine2';
  dummyHips.add(dummySpine);
  const dummySkeleton = new THREE.Skeleton([dummyHips, dummySpine]);
  const mesh = new THREE.SkinnedMesh(
    new THREE.BoxGeometry(0.2, 0.4, 0.2),
    new THREE.MeshStandardMaterial({ name: 'Armor_Cloth', color: '#7A634B' })
  );
  mesh.name = `${key}_Mesh`;
  mesh.bind(dummySkeleton);
  root.add(dummyHips, mesh);
  return {
    key,
    category: 'item',
    root,
    clips: [],
    clipNames: [],
    boundingBox: new THREE.Box3(),
    dispose: vi.fn(),
  };
}

describe('CharacterEquipmentController', () => {
  it('mounts rigid hair & moustache on sockets, syncs Character_Hair color, and hides hair under helm', () => {
    const { root } = createCharacterRig();
    const controller = new CharacterEquipmentController(root);

    const hair = createRigidItem('hair_short_crop');
    const moustache = createRigidItem('facial_hair_moustache');
    const overrides = { materialColors: { Character_Hair: '#8A3F26' } };

    expect(controller.setSlot('hair', hair, overrides)).toBe(true);
    expect(controller.setSlot('facialHair', moustache, overrides)).toBe(true);
    expect(root.getObjectByName('HairSocket')?.children).toContain(hair.root);
    expect(root.getObjectByName('FacialHairSocket')?.children).toContain(moustache.root);

    const hairMat = (hair.root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const stacheMat = (moustache.root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(`#${hairMat.color.getHexString()}`.toUpperCase()).toBe('#8A3F26');
    expect(`#${stacheMat.color.getHexString()}`.toUpperCase()).toBe('#8A3F26');

    // Equipping helm hides hair without removing it, leaving moustache visible
    const helm = createRigidItem('gear_helm_iron', 'Armor_Iron');
    expect(controller.setSlot('helm', helm)).toBe(true);
    expect(hair.root.visible).toBe(false);
    expect(moustache.root.visible).toBe(true);
    expect(controller.getHiddenSlots()).toEqual(['hair']);

    // Removing helm restores hair immediately
    controller.setSlot('helm', null);
    expect(hair.root.visible).toBe(true);
    expect(helm.dispose).toHaveBeenCalledTimes(1);

    controller.dispose();
  });

  it('rebinds skinned legs armor to the live skeleton and hides default subligaculum, pelvis, and upper legs', () => {
    const { root, armature, bones } = createCharacterRig();
    const controller = new CharacterEquipmentController(root);

    expect(controller.isBodyRegionVisible('legs_default')).toBe(true);
    expect(controller.isBodyRegionVisible('pelvis')).toBe(true);
    expect(controller.isBodyRegionVisible('upper_legs')).toBe(true);

    const legs = createSkinnedArmor('gear_legs_trousers');
    expect(controller.setSlot('legs', legs)).toBe(true);

    // Default loincloth and covered leg skin regions are culled (zero z-fighting / zero overdraw)
    expect(controller.isBodyRegionVisible('legs_default')).toBe(false);
    expect(controller.isBodyRegionVisible('pelvis')).toBe(false);
    expect(controller.isBodyRegionVisible('upper_legs')).toBe(false);
    expect(controller.isBodyRegionVisible('torso')).toBe(true);

    // Rebound mesh shares the character's LIVE bone instances
    const rebound = armature.getObjectByName('gear_legs_trousers_Mesh') as THREE.SkinnedMesh;
    expect(rebound).toBeDefined();
    expect(rebound.skeleton.bones[0]).toBe(bones.hips);
    expect(rebound.skeleton.bones[1]).toBe(bones.spine2);

    // Unequipping restores default subligaculum and disposes the gear instance
    controller.setSlot('legs', null);
    expect(armature.getObjectByName('gear_legs_trousers_Mesh')).toBeUndefined();
    expect(controller.isBodyRegionVisible('legs_default')).toBe(true);
    expect(controller.isBodyRegionVisible('pelvis')).toBe(true);
    expect(controller.isBodyRegionVisible('upper_legs')).toBe(true);
    expect(legs.dispose).toHaveBeenCalledTimes(1);

    controller.dispose();
  });

  it('attaches weapons cleanly to HandSocket.R and cleans up on dispose', () => {
    const { root } = createCharacterRig();
    const controller = new CharacterEquipmentController(root);
    const sword = createRigidItem('weapon_sword_iron', 'Armor_Iron');

    expect(controller.setSlot('mainHand', sword)).toBe(true);
    expect(root.getObjectByName('HandSocket.R')?.children).toContain(sword.root);

    controller.dispose();
    expect(sword.dispose).toHaveBeenCalledTimes(1);
    expect(root.getObjectByName('HandSocket.R')?.children).not.toContain(sword.root);
  });

  it('resolves GLTFLoader-sanitized dotted socket names (HandSocketR, HandSocketL)', () => {
    const root = new THREE.Group();
    const handR = new THREE.Object3D();
    handR.name = 'HandSocketR';
    const handL = new THREE.Object3D();
    handL.name = 'HandSocketL';
    root.add(handR, handL);

    const controller = new CharacterEquipmentController(root);
    const sword = createRigidItem('weapon_sword_iron', 'Gear_Iron');
    const bow = createRigidItem('weapon_bow_wood', 'Weapon_Ashwood');

    expect(controller.setSlot('mainHand', sword)).toBe(true);
    expect(controller.setSlot('offHand', bow)).toBe(true);
    expect(handR.children).toContain(sword.root);
    expect(handL.children).toContain(bow.root);

    controller.dispose();
  });

  it('animates dynamic bowstring pull-back, nocked arrow, release twang, and rest reset', () => {
    const root = new THREE.Group();
    const handL = new THREE.Object3D();
    handL.name = 'HandSocketL';
    const handR = new THREE.Object3D();
    handR.name = 'HandSocketR';
    handR.position.set(0, 0, -0.42);
    root.add(handL, handR);

    const bowRoot = new THREE.Group();
    const staticStr = new THREE.Mesh(new THREE.BoxGeometry(0.01, 1, 0.01));
    staticStr.name = 'Weapon_Bow_String';
    const top = new THREE.Object3D();
    top.name = 'BowStringTop';
    top.position.set(0, 0.55, -0.1);
    const mid = new THREE.Object3D();
    mid.name = 'BowStringMid';
    mid.position.set(0, 0, -0.1);
    const bot = new THREE.Object3D();
    bot.name = 'BowStringBottom';
    bot.position.set(0, -0.55, -0.1);
    const rest = new THREE.Object3D();
    rest.name = 'BowArrowRest';
    rest.position.set(0, 0.06, 0.04);
    bowRoot.add(staticStr, top, mid, bot, rest);

    const bow: InstantiatedModelAsset = {
      key: 'weapon_bow_wood',
      category: 'item',
      root: bowRoot,
      clips: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
      dispose: vi.fn(),
    };

    const controller = new CharacterEquipmentController(root);
    expect(controller.setSlot('offHand', bow)).toBe(true);

    const drawRig = bowRoot.getObjectByName('BowDrawRig')!;
    const arrow = bowRoot.getObjectByName('BowNockedArrow')!;
    expect(drawRig).toBeDefined();
    expect(drawRig.visible).toBe(false);
    expect(staticStr.visible).toBe(true);

    // At peak draw (0.65): static string hidden, dynamic string & arrow visible
    controller.updateBowDraw(0.65, true);
    expect(controller.getBowDrawWeight()).toBe(1);
    expect(staticStr.visible).toBe(false);
    expect(drawRig.visible).toBe(true);
    expect(arrow.visible).toBe(true);

    // At twang post-release (0.80): arrow hidden, drawWeight 0, dynamic string twangs
    controller.updateBowDraw(0.8, true);
    expect(controller.getBowDrawWeight()).toBe(0);
    expect(arrow.visible).toBe(false);

    // Inactive / finished (1.0): static string restored, draw rig hidden
    controller.updateBowDraw(1.0, false);
    expect(staticStr.visible).toBe(true);
    expect(drawRig.visible).toBe(false);

    controller.dispose();
    expect(bowRoot.getObjectByName('BowDrawRig')).toBeUndefined();
  });

  it('disposes owned skinned armor skeletons on unequip without disposing base skeleton', () => {
    const { root, armature, skeleton } = createCharacterRig();
    const controller = new CharacterEquipmentController(root);
    const baseDisposeSpy = vi.spyOn(skeleton, 'dispose');

    const rootArmor = new THREE.Group();
    const dummyHips = new THREE.Bone();
    dummyHips.name = 'mixamorig:Hips';
    const dummySpine = new THREE.Bone();
    dummySpine.name = 'mixamorig:Spine2';
    dummyHips.add(dummySpine);
    const armorInverse = new THREE.Matrix4().makeTranslation(0, 0.25, 0);
    const armorSkeleton = new THREE.Skeleton([dummyHips, dummySpine], [armorInverse, armorInverse.clone()]);
    const armorMesh = new THREE.SkinnedMesh(
      new THREE.BoxGeometry(0.2, 0.4, 0.2),
      new THREE.MeshStandardMaterial({ name: 'Armor_Cloth', color: '#7A634B' })
    );
    armorMesh.name = 'gear_legs_trousers_CustomInv';
    armorMesh.bind(armorSkeleton);
    rootArmor.add(dummyHips, armorMesh);

    const legs: InstantiatedModelAsset = {
      key: 'gear_legs_trousers',
      category: 'item',
      root: rootArmor,
      clips: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
      dispose: vi.fn(),
    };

    expect(controller.setSlot('legs', legs)).toBe(true);
    const rebound = armature.getObjectByName('gear_legs_trousers_CustomInv') as THREE.SkinnedMesh;
    expect(rebound.skeleton).not.toBe(skeleton);
    rebound.skeleton.computeBoneTexture();
    const ownedDisposeSpy = vi.spyOn(rebound.skeleton, 'dispose');

    controller.setSlot('legs', null);
    expect(ownedDisposeSpy).toHaveBeenCalledTimes(1);
    expect(rebound.skeleton.boneTexture).toBeNull();
    expect(baseDisposeSpy).not.toHaveBeenCalled();

    controller.dispose();
    expect(baseDisposeSpy).not.toHaveBeenCalled();
  });

  it('reuses baseSkeleton directly when skinned armor bones and inverses match', () => {
    const { root, armature, skeleton } = createCharacterRig();
    const controller = new CharacterEquipmentController(root);
    const baseDisposeSpy = vi.spyOn(skeleton, 'dispose');

    const rootArmor = new THREE.Group();
    const dummyBones = skeleton.bones.map((b) => {
      const clone = new THREE.Bone();
      clone.name = b.name;
      return clone;
    });
    const dummyInverses = skeleton.boneInverses.map((m) => m.clone());
    const armorSkeleton = new THREE.Skeleton(dummyBones, dummyInverses);
    const armorMesh = new THREE.SkinnedMesh(
      new THREE.BoxGeometry(0.2, 0.4, 0.2),
      new THREE.MeshStandardMaterial({ name: 'Armor_Cloth', color: '#7A634B' })
    );
    armorMesh.name = 'gear_legs_trousers_MatchBase';
    armorMesh.bind(armorSkeleton);
    rootArmor.add(dummyBones[0], armorMesh);

    const legs: InstantiatedModelAsset = {
      key: 'gear_legs_trousers',
      category: 'item',
      root: rootArmor,
      clips: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
      dispose: vi.fn(),
    };

    expect(controller.setSlot('legs', legs)).toBe(true);
    const rebound = armature.getObjectByName('gear_legs_trousers_MatchBase') as THREE.SkinnedMesh;
    expect(rebound.skeleton).toBe(skeleton);

    controller.setSlot('legs', null);
    expect(baseDisposeSpy).not.toHaveBeenCalled();

    controller.dispose();
    expect(baseDisposeSpy).not.toHaveBeenCalled();
  });
});
