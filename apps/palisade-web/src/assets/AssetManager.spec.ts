import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { AssetManifest } from './AssetTypes';
import { PalisadeAssetManager, resolveModelsBasePath } from './AssetManager';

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

describe('PalisadeAssetManager', () => {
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

    const manager = new PalisadeAssetManager({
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

    const manager = new PalisadeAssetManager({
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
    const manager = new PalisadeAssetManager({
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
    const manager = new PalisadeAssetManager({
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
});
