import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { PalisadeAssetManager } from '../../assets/AssetManager';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type { ModelPreviewContext } from './ModelPreviewEngine';
import { CharacterEquipmentPreviewPlugin } from './CharacterEquipmentPreviewPlugin';

function createCharacterInstance(): InstantiatedModelAsset {
  const root = new THREE.Group();
  const hairSocket = new THREE.Object3D();
  hairSocket.name = 'HairSocket';
  root.add(hairSocket);
  return {
    key: 'character_base',
    category: 'character',
    root,
    clips: [],
    clipNames: [],
    boundingBox: new THREE.Box3(),
    dispose: vi.fn(),
  };
}

function createHairInstance(key: string): InstantiatedModelAsset {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.1, 0.1),
    new THREE.MeshStandardMaterial({ name: 'Character_Hair', color: '#3B281E' })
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

describe('CharacterEquipmentPreviewPlugin', () => {
  it('loads and swaps slot items asynchronously and propagates material overrides', async () => {
    const hair = createHairInstance('hair_short_crop');
    const mockManager = {
      loadAsset: vi.fn(async () => ({})),
      instantiateAsset: vi.fn(() => hair),
    } as unknown as PalisadeAssetManager;

    let activeColor = '#3B281E';
    const plugin = new CharacterEquipmentPreviewPlugin({
      manager: mockManager,
      getOverrides: () => ({ materialColors: { Character_Hair: activeColor } }),
    });

    const character = createCharacterInstance();
    const ctx: ModelPreviewContext = {
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(),
      renderer: {} as THREE.WebGLRenderer,
      primaryGroup: new THREE.Group(),
      getActiveInstance: () => character,
      getPrimaryBounds: () => null,
      getAnimationController: () => null,
    };

    plugin.onAttach(ctx);
    plugin.setLoadout({ hair: 'hair_short_crop' });
    await Promise.resolve();
    await Promise.resolve();

    expect(character.root.getObjectByName('HairSocket')?.children).toContain(hair.root);

    activeColor = '#B98D4E';
    plugin.refreshOverrides();
    const hairMat = (hair.root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(`#${hairMat.color.getHexString()}`.toUpperCase()).toBe('#B98D4E');

    plugin.onDispose();
    expect(hair.dispose).toHaveBeenCalledTimes(1);
  });

  it('drives dynamic bow draw on tick while Attack_Bow_Shot is playing and resets on Idle', async () => {
    const bowRoot = new THREE.Group();
    const staticStr = new THREE.Mesh(new THREE.BoxGeometry(0.01, 1, 0.01));
    staticStr.name = 'Weapon_Bow_String';
    const top = new THREE.Object3D();
    top.name = 'BowStringTop';
    top.position.set(0, 0.5, 0);
    const mid = new THREE.Object3D();
    mid.name = 'BowStringMid';
    const bot = new THREE.Object3D();
    bot.name = 'BowStringBottom';
    bot.position.set(0, -0.5, 0);
    bowRoot.add(staticStr, top, mid, bot);

    const bow: InstantiatedModelAsset = {
      key: 'weapon_bow_wood',
      category: 'item',
      root: bowRoot,
      clips: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
      dispose: vi.fn(),
    };

    const character = createCharacterInstance();
    const handL = new THREE.Object3D();
    handL.name = 'HandSocketL';
    character.root.add(handL);

    let activeClip = 'Attack_Bow_Shot';
    let progress = 0.65;
    const mockAnim = {
      getState: () => ({ activeClip, isPlaying: true, loop: false }),
      getActiveProgress: () => progress,
    };

    const mockManager = {
      loadAsset: vi.fn(async () => ({})),
      instantiateAsset: vi.fn(() => bow),
    } as unknown as PalisadeAssetManager;

    const plugin = new CharacterEquipmentPreviewPlugin({ manager: mockManager });
    const ctx: ModelPreviewContext = {
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(),
      renderer: {} as THREE.WebGLRenderer,
      primaryGroup: new THREE.Group(),
      getActiveInstance: () => character,
      getPrimaryBounds: () => null,
      getAnimationController: () => mockAnim as never,
    };

    plugin.onAttach(ctx);
    plugin.setLoadout({ offHand: 'weapon_bow_wood' });
    await Promise.resolve();
    await Promise.resolve();

    plugin.onTick(0.016, ctx);
    expect(staticStr.visible).toBe(false);
    expect(bowRoot.getObjectByName('BowNockedArrow')?.visible).toBe(true);

    activeClip = 'Idle';
    progress = 0;
    plugin.onTick(0.016, ctx);
    expect(staticStr.visible).toBe(true);
    expect(bowRoot.getObjectByName('BowDrawRig')?.visible).toBe(false);

    plugin.onDispose();
  });
});
