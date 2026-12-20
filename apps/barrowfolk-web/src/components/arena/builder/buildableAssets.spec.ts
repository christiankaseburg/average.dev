import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  buildWireframeGroup,
  createProceduralBuildableGroup,
  disposeObject3D,
  normalizeBuildableScene,
  updateWireframeGroupColor,
} from './buildableAssets';

describe('buildableAssets', () => {
  it('normalizes an off-center mesh to sit flush on y = 0 within target footprint', () => {
    const rawGroup = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4));
    mesh.position.set(10, 5, -6);
    rawGroup.add(mesh);

    const normalized = normalizeBuildableScene(rawGroup, {
      width: 2,
      depth: 2,
      height: 2,
    });
    normalized.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(normalized);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    expect(box.min.y).toBeCloseTo(0, 3);
    expect(center.x).toBeCloseTo(0, 3);
    expect(center.z).toBeCloseTo(0, 3);
    expect(size.x).toBeCloseTo(2, 3);
    expect(size.y).toBeCloseTo(2, 3);
    expect(size.z).toBeCloseTo(2, 3);
  });

  it('builds a wireframe overlay group from procedural buildable meshes', () => {
    const fence = createProceduralBuildableGroup('wood_fence', {
      width: 2,
      depth: 0.35,
      height: 1.15,
    });
    const wireframe = buildWireframeGroup(fence, '#0ea5e9');

    const meshes: THREE.Mesh[] = [];
    const lines: THREE.LineSegments[] = [];
    wireframe.traverse((obj) => {
      if (obj instanceof THREE.Mesh) meshes.push(obj);
      if (obj instanceof THREE.LineSegments) lines.push(obj);
    });

    // 4 source meshes (2 posts + 2 rails) -> fill + wireframe + edge lines each
    expect(meshes.length).toBe(8);
    expect(lines.length).toBe(4);
  });

  it('updates wireframe colors in place and disposes owned resources without touching shared source geometries', () => {
    const fence = createProceduralBuildableGroup('wood_fence', {
      width: 2,
      depth: 0.35,
      height: 1.15,
    });
    const sourceGeoms: THREE.BufferGeometry[] = [];
    fence.traverse((obj) => {
      if (obj instanceof THREE.Mesh) sourceGeoms.push(obj.geometry);
    });
    const sourceDisposeSpy = vi.spyOn(sourceGeoms[0], 'dispose');

    const wireframe = buildWireframeGroup(fence, '#22c55e');
    updateWireframeGroupColor(wireframe, '#ef4444');

    let sawRedMesh = false;
    let sawRedLine = false;
    let lineDisposeSpy: ReturnType<typeof vi.spyOn> | null = null;
    wireframe.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
        if (obj.material.color.getHexString() === 'ef4444') sawRedMesh = true;
      }
      if (obj instanceof THREE.LineSegments && obj.material instanceof THREE.LineBasicMaterial) {
        if (obj.material.color.getHexString() === 'ef4444') sawRedLine = true;
        if (!lineDisposeSpy) lineDisposeSpy = vi.spyOn(obj.geometry, 'dispose');
      }
    });
    expect(sawRedMesh).toBe(true);
    expect(sawRedLine).toBe(true);

    disposeObject3D(wireframe, {
      disposeGeometries: false,
      disposeLineGeometriesOnly: true,
      disposeMaterials: true,
    });
    expect(sourceDisposeSpy).not.toHaveBeenCalled();
    expect(lineDisposeSpy).toHaveBeenCalledTimes(1);

    disposeObject3D(fence, { disposeGeometries: true, disposeMaterials: true });
    expect(sourceDisposeSpy).toHaveBeenCalledTimes(1);
  });
});
