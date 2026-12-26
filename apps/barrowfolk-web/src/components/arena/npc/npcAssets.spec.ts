import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  NPC_REGISTRY,
  getNpcVisualDefinition,
  normalizeNpcScene,
  resolveNpcClips,
} from './npcAssets';

describe('npcAssets', () => {
  it('registers visual metadata, model URLs, and semantic animation keys for all NPC types', () => {
    expect(NPC_REGISTRY.harpy_creep.animations.walking).toBeTruthy();
    expect(NPC_REGISTRY.harpy_creep.animations.attacking).toBeTruthy();
    expect(NPC_REGISTRY.harpy_creep.modelUrl).toBe('/assets/models/npcs/HarpyCreep.glb');
    expect(NPC_REGISTRY.minotaur_boss.targetHeight).toBeGreaterThan(
      NPC_REGISTRY.harpy_creep.targetHeight
    );
    expect(getNpcVisualDefinition('minotaur_boss').label).toBe('Minotaur Boss');
    expect(NPC_REGISTRY.gorlock_boss.modelUrl).toBe('/assets/models/npcs/GorlockBoss.glb');
    expect(NPC_REGISTRY.gorlock_boss.animations.idle).toBe('Idle');
    expect(NPC_REGISTRY.gorlock_boss.animations.attacking).toBe('Attack');
    expect(getNpcVisualDefinition('gorlock_boss').label).toBe('Gorlock');
  });

  it('normalizes an NPC glTF scene to sit flush on y = 0 at canonical targetHeight', () => {
    const raw = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2));
    mesh.position.set(5, -3, 2);
    raw.add(mesh);

    const normalized = normalizeNpcScene(raw, 2.8);
    normalized.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(normalized);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    expect(box.min.y).toBeCloseTo(0, 3);
    expect(center.x).toBeCloseTo(0, 3);
    expect(center.z).toBeCloseTo(0, 3);
    expect(size.y).toBeCloseTo(2.8, 3);
  });

  it('clones skinned NPC skeletons independently and disables frustum culling', () => {
    const source = new THREE.Group();
    const bone = new THREE.Bone();
    bone.name = 'pelvis';
    source.add(bone);

    const geom = new THREE.BoxGeometry(1, 2, 1);
    const vertCount = geom.getAttribute('position').count;
    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    for (let i = 0; i < vertCount; i += 1) {
      skinWeights[i * 4] = 1;
    }
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    const skinned = new THREE.SkinnedMesh(geom, new THREE.MeshStandardMaterial());
    const skeleton = new THREE.Skeleton([bone]);
    skinned.bind(skeleton);
    source.add(skinned);

    const normalized = normalizeNpcScene(source, 2.8);
    let clonedSkinned: THREE.SkinnedMesh | null = null;
    normalized.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        clonedSkinned = obj;
      }
    });

    expect(clonedSkinned).not.toBeNull();
    const found = clonedSkinned as unknown as THREE.SkinnedMesh;
    expect(found.frustumCulled).toBe(false);
    expect(found.skeleton).not.toBe(skeleton);
    expect(found.skeleton.bones[0]).not.toBe(bone);
    expect(found.skeleton.bones[0].name).toBe('pelvis');
  });

  it('resolves NPC animation clips exactly and case-insensitively and returns empty when missing', () => {
    const def = getNpcVisualDefinition('minotaur_boss');
    const idleClip = new THREE.AnimationClip('Idle', 2, []);
    const walkClip = new THREE.AnimationClip('walk', 1.2, []);
    const attackClip = new THREE.AnimationClip('ATTACK', 1, []);
    const extraClip = new THREE.AnimationClip('UnusedDance', 1, []);

    const resolved = resolveNpcClips(
      [idleClip, walkClip, attackClip, extraClip],
      def.animations
    );
    expect(resolved.availableActions).toEqual(['idle', 'walking', 'attacking']);
    expect(resolved.clipsByAction.idle).toBe(idleClip);
    expect(resolved.clipsByAction.walking).toBe(walkClip);
    expect(resolved.clipsByAction.attacking).toBe(attackClip);
    expect(resolved.clipsByAction.hurt).toBeUndefined();
    expect(resolved.clipsByAction.dead).toBeUndefined();

    const empty = resolveNpcClips([], def.animations);
    expect(empty.availableActions).toEqual([]);
    expect(empty.clipsByAction).toEqual({});
  });
});
