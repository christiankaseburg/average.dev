import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  applyModelOverrides,
  disposeOwnedMaterials,
  serializeModelOverrides,
} from './modelOverrides';

function createFixture() {
  const sharedA = new THREE.MeshStandardMaterial({
    name: 'Material_A',
    color: '#DCAA82',
  });
  const sharedB = new THREE.MeshStandardMaterial({
    name: 'Material_B',
    color: '#7A634B',
  });
  const sharedUnlisted = new THREE.MeshStandardMaterial({
    name: 'Material_C',
    color: '#382518',
  });
  const basic = new THREE.MeshBasicMaterial({
    name: 'Material_A',
    color: '#FFFFFF',
  });

  const mesh1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedA);
  const mesh2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedA);
  const mesh3 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedB);
  const mesh4 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedUnlisted);
  const mesh5 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), basic);

  const root = new THREE.Group();
  root.add(mesh1, mesh2, mesh3, mesh4, mesh5);

  return { root, mesh1, mesh2, mesh3, mesh4, mesh5, sharedA, sharedB, sharedUnlisted, basic };
}

describe('modelOverrides', () => {
  it('serializes override maps deterministically regardless of key order', () => {
    expect(serializeModelOverrides(undefined)).toBe('');
    expect(serializeModelOverrides({ materialColors: {} })).toBe('');
    expect(
      serializeModelOverrides({
        materialColors: { Material_B: '#7a634b', Material_A: '#dcaa82' },
      })
    ).toBe('Material_A=#DCAA82|Material_B=#7A634B');
  });

  it('clones only overridden standard/physical materials, deduplicates clones, reverts removed keys, and disposes cleanly', () => {
    const {
      root,
      mesh1,
      mesh2,
      mesh3,
      mesh4,
      mesh5,
      sharedA,
      sharedB,
      sharedUnlisted,
      basic,
    } = createFixture();

    applyModelOverrides(root, {
      materialColors: {
        Material_A: '#7A4B2E',
        Material_B: '#7E2E2B',
      },
    });

    // Cached template materials and unrelated meshes remain untouched
    expect(`#${sharedA.color.getHexString()}`.toUpperCase()).toBe('#DCAA82');
    expect(`#${sharedB.color.getHexString()}`.toUpperCase()).toBe('#7A634B');
    expect(mesh4.material).toBe(sharedUnlisted);
    expect(mesh5.material).toBe(basic);

    // Cloned Material_A is deduplicated across mesh1 and mesh2
    expect(mesh1.material).not.toBe(sharedA);
    expect(mesh1.material).toBe(mesh2.material);
    const clonedA = mesh1.material as THREE.MeshStandardMaterial;
    const clonedB = mesh3.material as THREE.MeshStandardMaterial;
    expect(`#${clonedA.color.getHexString()}`.toUpperCase()).toBe('#7A4B2E');
    expect(`#${clonedB.color.getHexString()}`.toUpperCase()).toBe('#7E2E2B');

    // Removing Material_B restores its recorded original color while updating Material_A
    const disposeASpy = vi.spyOn(clonedA, 'dispose');
    const disposeBSpy = vi.spyOn(clonedB, 'dispose');
    applyModelOverrides(root, {
      materialColors: { Material_A: '#C68E64' },
    });
    expect(mesh1.material).toBe(clonedA);
    expect(`#${clonedA.color.getHexString()}`.toUpperCase()).toBe('#C68E64');
    expect(`#${clonedB.color.getHexString()}`.toUpperCase()).toBe('#7A634B');

    disposeOwnedMaterials(root);
    expect(disposeASpy).toHaveBeenCalledTimes(1);
    expect(disposeBSpy).toHaveBeenCalledTimes(1);
  });
});
