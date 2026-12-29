import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { AssetManifest } from './AssetTypes';
import { AssetManager, resolveModelsBasePath } from './AssetManager';

const MOCK_MANIFEST: AssetManifest = {
  version: 1,
  assets: {
    character_base: {
      key: 'character_base',
      category: 'character',
      file: 'characters/character_base.glb',
      bytes: 16,
      animations: ['Idle', 'Move', 'Attack'],
    },
  },
};

function createStreamingResponse(chunks: Uint8Array[]): Response {
  const totalBytes = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  let index = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(chunks[index]);
      index += 1;
    },
  });
  return new Response(body, {
    status: 200,
    headers: { 'content-length': String(totalBytes) },
  });
}

function createFakeGlbResult() {
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 1.7, 0.4),
    new THREE.MeshStandardMaterial({ name: 'Character_Skin', color: '#DCAA82' })
  );
  scene.add(mesh);
  return {
    scene,
    animations: [
      new THREE.AnimationClip('Idle', 2.0, []),
      new THREE.AnimationClip('Move', 0.8, []),
      new THREE.AnimationClip('Attack', 0.8, []),
    ],
  };
}

describe('AssetManager', () => {
  it('resolves models base path with trailing slash', () => {
    expect(resolveModelsBasePath()).toBe('/assets/models/');
    expect(resolveModelsBasePath('https://cdn.example.com/models')).toBe(
      'https://cdn.example.com/models/'
    );
    expect(resolveModelsBasePath('/custom/')).toBe('/custom/');
  });

  it('loads manifest once, streams preload progress, caches, and instantiates clones', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('manifest.json')) {
        return new Response(JSON.stringify(MOCK_MANIFEST), { status: 200 });
      }
      return createStreamingResponse([new Uint8Array(8), new Uint8Array(8)]);
    });
    const parseGlbMock = vi.fn(async () => createFakeGlbResult());

    const manager = new AssetManager({
      basePath: '/assets/models/',
      fetchImpl: fetchMock,
      parseGlbImpl: parseGlbMock,
    });

    const snapshots: number[] = [];
    const unsubscribe = manager.subscribe(() => {
      snapshots.push(manager.getPreloadSnapshot().progressPercent);
    });

    const result = await manager.preload(['character_base']);
    expect(result.status).toBe('ready');
    expect(result.loadedCount).toBe(1);
    expect(result.totalCount).toBe(1);
    expect(result.progressPercent).toBe(100);
    expect(snapshots).toContain(50);
    expect(parseGlbMock).toHaveBeenCalledTimes(1);

    // Second preload reuses cache without re-fetching
    await manager.preload(['character_base']);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const instanceA = manager.instantiateAsset('character_base');
    const instanceB = manager.instantiateAsset('character_base');
    expect(instanceA).not.toBeNull();
    expect(instanceB).not.toBeNull();
    expect(instanceA?.root).not.toBe(instanceB?.root);
    expect(instanceA?.clipNames).toEqual(['Idle', 'Move', 'Attack']);

    instanceA?.dispose();
    instanceB?.dispose();
    unsubscribe();
  });

  it('surfaces errors cleanly and recovers on retryPreload', async () => {
    let shouldFail = true;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('manifest.json')) {
        return new Response(JSON.stringify(MOCK_MANIFEST), { status: 200 });
      }
      if (shouldFail) {
        return new Response('boom', { status: 503 });
      }
      return new Response(new Uint8Array(8), { status: 200 });
    });

    const manager = new AssetManager({
      fetchImpl: fetchMock,
      parseGlbImpl: async () => createFakeGlbResult(),
    });

    const failed = await manager.preload(['character_base']);
    expect(failed.status).toBe('error');
    expect(failed.error).toContain('503');
    expect(manager.getLoadedAsset('character_base')).toBeNull();

    shouldFail = false;
    const recovered = await manager.retryPreload(['character_base']);
    expect(recovered.error).toBeNull();
    expect(recovered.status).toBe('ready');
    expect(manager.getLoadedAsset('character_base')).not.toBeNull();
  });

  it('reports an error when requesting a key missing from the manifest', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(MOCK_MANIFEST), { status: 200 });
    });
    const manager = new AssetManager({
      fetchImpl: fetchMock,
      parseGlbImpl: async () => createFakeGlbResult(),
    });

    await expect(manager.loadAsset('unknown_model')).rejects.toThrow(/missing from asset manifest/);
    expect(manager.instantiateAsset('unknown_model')).toBeNull();
  });

  it('applies generic ModelInstanceOverrides per instance without mutating cached templates or siblings', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('manifest.json')) {
        return new Response(JSON.stringify(MOCK_MANIFEST), { status: 200 });
      }
      return new Response(new Uint8Array(8), { status: 200 });
    });
    const templateResult = createFakeGlbResult();
    const manager = new AssetManager({
      fetchImpl: fetchMock,
      parseGlbImpl: async () => templateResult,
    });

    await manager.preload(['character_base']);

    const overridden = manager.instantiateAsset('character_base', {
      materialColors: { Character_Skin: '#7A4B2E' },
    });
    const plain = manager.instantiateAsset('character_base');

    const overriddenMesh = overridden?.root.children[0].children[0] as THREE.Mesh;
    const plainMesh = plain?.root.children[0].children[0] as THREE.Mesh;
    const templateMesh = templateResult.scene.children[0] as THREE.Mesh;

    expect(
      `#${(overriddenMesh.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#7A4B2E');
    expect(
      `#${(plainMesh.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#DCAA82');
    expect(
      `#${(templateMesh.material as THREE.MeshStandardMaterial).color.getHexString()}`.toUpperCase()
    ).toBe('#DCAA82');

    overridden?.dispose();
    plain?.dispose();
  });

  it('consolidates sibling SkinnedMesh skeletons per clone and disposes boneTextures cleanly', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('manifest.json')) {
        return new Response(JSON.stringify(MOCK_MANIFEST), { status: 200 });
      }
      return new Response(new Uint8Array(8), { status: 200 });
    });

    const scene = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    const spine = new THREE.Bone();
    spine.name = 'Spine';
    hips.add(spine);
    scene.add(hips);
    const createSkinnedBoxGeo = (): THREE.BoxGeometry => {
      const geo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
      const count = geo.attributes.position.count;
      const skinIndices = new Uint16Array(count * 4);
      const skinWeights = new Float32Array(count * 4);
      for (let i = 0; i < count; i += 1) {
        skinWeights[i * 4] = 1;
      }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      return geo;
    };

    const sharedTemplateSkeleton = new THREE.Skeleton([hips, spine]);
    const meshA = new THREE.SkinnedMesh(
      createSkinnedBoxGeo(),
      new THREE.MeshStandardMaterial({ color: '#DCAA82' })
    );
    meshA.name = 'PartA';
    meshA.bind(sharedTemplateSkeleton);
    const meshB = new THREE.SkinnedMesh(
      createSkinnedBoxGeo(),
      new THREE.MeshStandardMaterial({ color: '#DCAA82' })
    );
    meshB.name = 'PartB';
    meshB.bind(sharedTemplateSkeleton);
    scene.add(meshA, meshB);

    const manager = new AssetManager({
      fetchImpl: fetchMock,
      parseGlbImpl: async () => ({ scene, animations: [] }),
    });
    const preloaded = await manager.preload(['character_base']);
    expect(preloaded.status).toBe('ready');

    const instA = manager.instantiateAsset('character_base');
    const instB = manager.instantiateAsset('character_base');
    expect(instA).not.toBeNull();
    expect(instB).not.toBeNull();
    if (!instA || !instB) {
      throw new Error('Expected character_base instances to be created');
    }

    const a1 = instA.root.getObjectByName('PartA') as THREE.SkinnedMesh;
    const a2 = instA.root.getObjectByName('PartB') as THREE.SkinnedMesh;
    const b1 = instB.root.getObjectByName('PartA') as THREE.SkinnedMesh;
    const b2 = instB.root.getObjectByName('PartB') as THREE.SkinnedMesh;

    // Sibling SkinnedMeshes inside each instance share 1 skeleton
    expect(a1.skeleton).toBe(a2.skeleton);
    expect(b1.skeleton).toBe(b2.skeleton);
    // Separate instances keep independent skeletons distinct from the cached template
    expect(a1.skeleton).not.toBe(b1.skeleton);
    expect(a1.skeleton).not.toBe(sharedTemplateSkeleton);

    a1.skeleton.computeBoneTexture();
    b1.skeleton.computeBoneTexture();
    const disposeSpyA = vi.spyOn(a1.skeleton, 'dispose');
    const disposeSpyB = vi.spyOn(b1.skeleton, 'dispose');

    instA.dispose();
    expect(disposeSpyA).toHaveBeenCalledTimes(1);
    expect(a1.skeleton.boneTexture).toBeNull();
    expect(disposeSpyB).not.toHaveBeenCalled();
    expect(b1.skeleton.boneTexture).not.toBeNull();

    instB.dispose();
    expect(disposeSpyB).toHaveBeenCalledTimes(1);
    expect(b1.skeleton.boneTexture).toBeNull();
  });

  it('preloads multiple assets concurrently, fans out in-flight progress, and scopes snapshots per keyset', async () => {
    const manifest: AssetManifest = {
      version: 1,
      assets: {
        a: { key: 'a', category: 'item', file: 'items/a.glb', bytes: 8, animations: [] },
        b: { key: 'b', category: 'item', file: 'items/b.glb', bytes: 8, animations: [] },
        c: { key: 'c', category: 'item', file: 'items/c.glb', bytes: 8, animations: [] },
      },
    };
    let inFlight = 0;
    let maxInFlight = 0;
    const manager = new AssetManager({
      preloadConcurrency: 2,
      fetchImpl: async (url: string) => {
        if (url.endsWith('manifest.json')) {
          return new Response(JSON.stringify(manifest), { status: 200 });
        }
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 15));
        inFlight -= 1;
        return new Response(new Uint8Array(8), { status: 200 });
      },
      parseGlbImpl: async () => createFakeGlbResult(),
    });

    const p1: number[] = [];
    const p2: number[] = [];
    await Promise.all([
      manager.loadAsset('a', (f) => p1.push(f)),
      manager.loadAsset('a', (f) => p2.push(f)),
    ]);
    expect(p1).toContain(1);
    expect(p2).toContain(1);

    await manager.preload(['b', 'c']);
    expect(maxInFlight).toBeLessThanOrEqual(2);
    const snapA = manager.getScopedPreloadSnapshot(['a']);
    const snapA2 = manager.getScopedPreloadSnapshot(['a']);
    expect(snapA).toBe(snapA2);
    expect(snapA.status).toBe('ready');
    expect(manager.getScopedPreloadSnapshot(['b', 'c']).status).toBe('ready');
    expect(manager.getLoadedAsset('b')?.hasSkinnedMesh).toBe(false);
  });
});
