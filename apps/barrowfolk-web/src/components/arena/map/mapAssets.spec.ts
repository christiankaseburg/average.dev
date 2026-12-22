import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  MAP_ASSET_DEFINITIONS,
  MAP_ASSET_REGISTRY,
  PUBLISHED_MAP_MODEL_URLS,
  createProceduralMapParts,
  disposeInstancedParts,
  extractNormalizedInstancedMeshParts,
} from './mapAssets';

describe('mapAssets', () => {
  it('registers canonical dimensions and creates disposable procedural parts for every map asset', () => {
    expect(MAP_ASSET_DEFINITIONS.length).toBeGreaterThanOrEqual(13);
    expect(PUBLISHED_MAP_MODEL_URLS).toHaveLength(12);

    for (const def of MAP_ASSET_DEFINITIONS) {
      const parts = createProceduralMapParts(def.id);
      expect(parts.length).toBeGreaterThan(0);

      const bounds = new THREE.Box3();
      for (const part of parts) {
        part.geometry.computeBoundingBox();
        if (part.geometry.boundingBox) {
          bounds.union(part.geometry.boundingBox);
        }
      }
      const size = new THREE.Vector3();
      bounds.getSize(size);
      expect(size.y).toBeGreaterThan(0);

      if (def.groundAlign === 'bottom') {
        expect(bounds.min.y).toBeGreaterThanOrEqual(-0.08);
      } else {
        expect(bounds.max.y).toBeLessThanOrEqual(0.05);
      }

      disposeInstancedParts(parts);
    }
  });

  it('normalizes loaded GLB scenes to canonical scale and top/bottom grounding', () => {
    const rawTileGroup = new THREE.Group();
    const rawTileMesh = new THREE.Mesh(
      new THREE.BoxGeometry(10, 2, 5),
      new THREE.MeshStandardMaterial({ color: '#ddd' })
    );
    rawTileMesh.position.set(3, 5, -2);
    rawTileGroup.add(rawTileMesh);

    const tileDef = MAP_ASSET_REGISTRY.tile_limestone_plaza;
    const tileParts = extractNormalizedInstancedMeshParts(rawTileGroup, tileDef);
    expect(tileParts).toHaveLength(1);
    const tileBox = tileParts[0].geometry.boundingBox;
    expect(tileBox).not.toBeNull();
    if (tileBox) {
      const tileSize = new THREE.Vector3();
      tileBox.getSize(tileSize);
      expect(tileSize.x).toBeCloseTo(2.0, 3);
      expect(tileSize.z).toBeCloseTo(2.0, 3);
      expect(tileBox.max.y).toBeCloseTo(0, 3);
    }
    disposeInstancedParts(tileParts);

    const rawTreeGroup = new THREE.Group();
    const rawTreeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 10, 2),
      new THREE.MeshStandardMaterial({ color: '#475' })
    );
    rawTreeMesh.position.set(0, 8, 0);
    rawTreeGroup.add(rawTreeMesh);

    const treeDef = MAP_ASSET_REGISTRY.olive_tree;
    const treeParts = extractNormalizedInstancedMeshParts(rawTreeGroup, treeDef);
    const treeBox = treeParts[0].geometry.boundingBox;
    expect(treeBox).not.toBeNull();
    if (treeBox) {
      const treeSize = new THREE.Vector3();
      treeBox.getSize(treeSize);
      expect(treeSize.y).toBeCloseTo(4.2, 3);
      expect(treeBox.min.y).toBeCloseTo(0, 3);
    }
    disposeInstancedParts(treeParts);
  });

  it('dequantizes KHR_mesh_quantization Int16 attributes before baking canonical transforms', () => {
    const quantizedGeom = new THREE.BufferGeometry();
    // Unit cube stored as normalized Int16 coordinates [-32767, 32767]
    const rawCoords = new Int16Array([
      -10865, -32767, -11001,
      10865, 32767, 11001,
      -10865, 32767, -11001,
    ]);
    quantizedGeom.setAttribute(
      'position',
      new THREE.BufferAttribute(rawCoords, 3, true)
    );
    const quantizedMesh = new THREE.Mesh(
      quantizedGeom,
      new THREE.MeshStandardMaterial({ color: '#ccc' })
    );
    quantizedMesh.position.set(0, 1.02, 0);
    quantizedMesh.scale.setScalar(1.02);

    const group = new THREE.Group();
    group.add(quantizedMesh);

    const pillarDef = MAP_ASSET_REGISTRY.wall_junction_pillar;
    const parts = extractNormalizedInstancedMeshParts(group, pillarDef);
    expect(parts).toHaveLength(1);
    const box = parts[0].geometry.boundingBox;
    expect(box).not.toBeNull();
    if (box) {
      expect(box.min.y).toBeCloseTo(0, 3);
      expect(box.max.y).toBeCloseTo(pillarDef.targetHeight, 3);
    }
    disposeInstancedParts(parts);
  });
});
