import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BowDrawRigController } from './BowDrawRigController';

function makeRigFixture() {
  const character = new THREE.Group();
  const handR = new THREE.Object3D();
  handR.name = 'HandSocket.R';
  handR.position.set(0, 0, -0.35);
  character.add(handR);

  const bowRoot = new THREE.Group();
  const staticString = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 1, 0.01),
    new THREE.MeshBasicMaterial()
  );
  staticString.name = 'Weapon_Bow_String';
  const top = new THREE.Object3D();
  top.name = 'BowStringTop';
  top.position.set(0, 0.5, 0);
  const mid = new THREE.Object3D();
  mid.name = 'BowStringMid';
  mid.position.set(0, 0, 0);
  const bot = new THREE.Object3D();
  bot.name = 'BowStringBottom';
  bot.position.set(0, -0.5, 0);
  const rest = new THREE.Object3D();
  rest.name = 'BowArrowRest';
  rest.position.set(0, 0, 0.25);

  bowRoot.add(staticString, top, mid, bot, rest);
  character.add(bowRoot);
  return { character, bowRoot, staticString };
}

describe('BowDrawRigController', () => {
  it('animates draw weight, hides static string, shows nocked fire arrow glow, and disposes cleanly', () => {
    const { character, bowRoot, staticString } = makeRigFixture();
    const ctrl = BowDrawRigController.create(character, bowRoot, {
      stringColor: '#fde047',
      emissiveColor: '#ff5a1f',
      emissiveIntensity: 0.72,
      nockedArrowColor: '#ea580c',
      nockedArrowEmissive: '#fde047',
    });
    expect(ctrl).not.toBeNull();
    if (!ctrl) {
      return;
    }

    const drawRig = bowRoot.getObjectByName('BowDrawRig')!;
    const arrowGlow = bowRoot.getObjectByName('BowNockedArrowGlow')!;
    expect(drawRig.visible).toBe(false);
    expect(arrowGlow).toBeDefined();

    // Mid-draw hides static string and activates dynamic draw rig + arrow glow
    ctrl.update(0.62, true);
    expect(ctrl.getWeight()).toBe(1);
    expect(staticString.visible).toBe(false);
    expect(drawRig.visible).toBe(true);

    // Idle restores static string
    ctrl.update(0, false);
    expect(ctrl.getWeight()).toBe(0);
    expect(staticString.visible).toBe(true);
    expect(drawRig.visible).toBe(false);

    ctrl.dispose();
    expect(bowRoot.getObjectByName('BowDrawRig')).toBeUndefined();
    expect(staticString.visible).toBe(true);
  });

  it('returns null when bow anchor nodes are missing', () => {
    const character = new THREE.Group();
    const bowRoot = new THREE.Group();
    expect(BowDrawRigController.create(character, bowRoot)).toBeNull();
  });
});
