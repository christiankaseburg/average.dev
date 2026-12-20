import * as THREE from 'three';
import type { BuildableFootprint } from '@average.dev/barrowfolk-shared';

/**
 * Clones a loaded glTF scene, centers X/Z at the origin, grounds min.y at 0,
 * and uniformly scales the model to fit within the target world footprint.
 */
export function normalizeBuildableScene(
  source: THREE.Object3D,
  footprint: BuildableFootprint
): THREE.Group {
  const clone = source.clone(true);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const inner = new THREE.Group();
  inner.add(clone);
  inner.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(inner);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  const safeW = Math.max(size.x, 0.01);
  const safeH = Math.max(size.y, 0.01);
  const safeD = Math.max(size.z, 0.01);

  const scale = Math.min(
    footprint.width / safeW,
    footprint.height / safeH,
    footprint.depth / safeD
  );

  clone.position.set(-center.x, -box.min.y, -center.z);
  const wrapper = new THREE.Group();
  wrapper.add(inner);
  wrapper.scale.setScalar(scale);
  return wrapper;
}

/**
 * Creates a procedural fallback 3D group centered at X/Z = 0 with bottom at y = 0
 * so Builder Mode can be tested before Meshy.ai .glb exports are dropped in.
 */
export function createProceduralBuildableGroup(
  buildableId: string,
  footprint: BuildableFootprint
): THREE.Group {
  const group = new THREE.Group();

  switch (buildableId) {
    case 'wood_fence': {
      const postMat = new THREE.MeshStandardMaterial({
        color: '#6b4423',
        roughness: 0.85,
        metalness: 0.05,
      });
      const railMat = new THREE.MeshStandardMaterial({
        color: '#8b5a2b',
        roughness: 0.82,
        metalness: 0.05,
      });

      const postGeom = new THREE.BoxGeometry(0.16, footprint.height, 0.16);
      const postOffset = footprint.width / 2 - 0.08;
      for (const x of [-postOffset, postOffset]) {
        const post = new THREE.Mesh(postGeom, postMat);
        post.position.set(x, footprint.height / 2, 0);
        post.castShadow = true;
        post.receiveShadow = true;
        group.add(post);
      }

      const railGeom = new THREE.BoxGeometry(footprint.width - 0.08, 0.12, 0.08);
      for (const y of [footprint.height * 0.35, footprint.height * 0.72]) {
        const rail = new THREE.Mesh(railGeom, railMat);
        rail.position.set(0, y, 0);
        rail.castShadow = true;
        rail.receiveShadow = true;
        group.add(rail);
      }
      break;
    }

    case 'stone_pillar': {
      const stoneMat = new THREE.MeshStandardMaterial({
        color: '#78716c',
        roughness: 0.9,
        metalness: 0.06,
      });
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(footprint.width, 0.24, footprint.depth),
        stoneMat
      );
      plinth.position.set(0, 0.12, 0);
      const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(
          footprint.width * 0.72,
          footprint.height - 0.44,
          footprint.depth * 0.72
        ),
        stoneMat
      );
      shaft.position.set(0, footprint.height / 2, 0);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(footprint.width * 0.92, 0.2, footprint.depth * 0.92),
        stoneMat
      );
      cap.position.set(0, footprint.height - 0.1, 0);
      for (const mesh of [plinth, shaft, cap]) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      break;
    }

    case 'oak_barrel': {
      const woodMat = new THREE.MeshStandardMaterial({
        color: '#854d0e',
        roughness: 0.78,
        metalness: 0.08,
      });
      const bandMat = new THREE.MeshStandardMaterial({
        color: '#3f3f46',
        roughness: 0.45,
        metalness: 0.65,
      });
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(
          footprint.width * 0.44,
          footprint.width * 0.4,
          footprint.height,
          16
        ),
        woodMat
      );
      body.position.set(0, footprint.height / 2, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const bandGeom = new THREE.CylinderGeometry(
        footprint.width * 0.46,
        footprint.width * 0.46,
        0.08,
        16
      );
      for (const y of [footprint.height * 0.24, footprint.height * 0.76]) {
        const band = new THREE.Mesh(bandGeom, bandMat);
        band.position.set(0, y, 0);
        group.add(band);
      }
      break;
    }

    case 'timber_bench': {
      const woodMat = new THREE.MeshStandardMaterial({
        color: '#92400e',
        roughness: 0.84,
        metalness: 0.05,
      });
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(footprint.width, 0.12, footprint.depth),
        woodMat
      );
      seat.position.set(0, footprint.height - 0.06, 0);
      seat.castShadow = true;
      seat.receiveShadow = true;
      group.add(seat);

      const legGeom = new THREE.BoxGeometry(0.14, footprint.height - 0.12, footprint.depth * 0.82);
      const legOffset = footprint.width / 2 - 0.18;
      for (const x of [-legOffset, legOffset]) {
        const leg = new THREE.Mesh(legGeom, woodMat);
        leg.position.set(x, (footprint.height - 0.12) / 2, 0);
        leg.castShadow = true;
        leg.receiveShadow = true;
        group.add(leg);
      }
      break;
    }

    case 'wooden_crate':
    default: {
      const crateMat = new THREE.MeshStandardMaterial({
        color: '#a16207',
        roughness: 0.82,
        metalness: 0.05,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: '#713f12',
        roughness: 0.86,
        metalness: 0.05,
      });
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(footprint.width, footprint.height, footprint.depth),
        crateMat
      );
      core.position.set(0, footprint.height / 2, 0);
      core.castShadow = true;
      core.receiveShadow = true;
      group.add(core);

      const band = new THREE.Mesh(
        new THREE.BoxGeometry(footprint.width * 1.03, 0.14, footprint.depth * 1.03),
        trimMat
      );
      band.position.set(0, footprint.height * 0.5, 0);
      group.add(band);
      break;
    }
  }

  return group;
}

/**
 * Generates a stylized build-mode wireframe view group from any 3D object
 * (translucent fill + wireframe shell + crisp edge lines) to distinguish
 * build previews and selected objects from placed solid geometry.
 */
export function buildWireframeGroup(
  source: THREE.Object3D,
  colorHex: string,
  fillOpacity = 0.2,
  lineOpacity = 0.92
): THREE.Group {
  const result = new THREE.Group();
  source.updateMatrixWorld(true);

  const rootInverse = new THREE.Matrix4().copy(source.matrixWorld).invert();
  const fillMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: fillOpacity,
    depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    wireframe: true,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: lineOpacity,
  });

  const relMatrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  source.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;

    relMatrix.multiplyMatrices(rootInverse, obj.matrixWorld);
    relMatrix.decompose(pos, quat, scl);

    const fillMesh = new THREE.Mesh(obj.geometry, fillMat);
    fillMesh.position.copy(pos);
    fillMesh.quaternion.copy(quat);
    fillMesh.scale.copy(scl);
    result.add(fillMesh);

    const wireMesh = new THREE.Mesh(obj.geometry, wireMat);
    wireMesh.position.copy(pos);
    wireMesh.quaternion.copy(quat);
    wireMesh.scale.copy(scl);
    result.add(wireMesh);

    const edges = new THREE.EdgesGeometry(obj.geometry, 24);
    const lineSegments = new THREE.LineSegments(edges, edgeMat);
    lineSegments.position.copy(pos);
    lineSegments.quaternion.copy(quat);
    lineSegments.scale.copy(scl);
    result.add(lineSegments);
  });

  return result;
}

/**
 * Updates the color of all materials inside a wireframe overlay group in place
 * without rebuilding geometries or allocating new GPU buffers.
 */
export function updateWireframeGroupColor(group: THREE.Group, colorHex: string): void {
  const seen = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) && !(obj instanceof THREE.LineSegments)) {
      return;
    }
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of materials) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      if (
        mat instanceof THREE.MeshBasicMaterial ||
        mat instanceof THREE.LineBasicMaterial
      ) {
        mat.color.set(colorHex);
      }
    }
  });
}

export interface DisposeObjectOptions {
  disposeGeometries: boolean;
  disposeMaterials: boolean;
  disposeLineGeometriesOnly?: boolean;
}

/**
 * Deduplicates and disposes geometries and/or materials owned by a Three.js
 * Object3D subtree. Pass `disposeGeometries: false` and
 * `disposeLineGeometriesOnly: true` for wireframe overlays sharing source meshes.
 */
export function disposeObject3D(
  root: THREE.Object3D,
  options: DisposeObjectOptions
): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && options.disposeGeometries) {
      geometries.add(obj.geometry);
    }
    if (
      obj instanceof THREE.LineSegments &&
      obj.geometry &&
      (options.disposeGeometries || options.disposeLineGeometriesOnly)
    ) {
      geometries.add(obj.geometry);
    }
    if (
      options.disposeMaterials &&
      (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments)
    ) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat) materials.add(mat);
      }
    }
  });

  for (const geom of geometries) {
    geom.dispose();
  }
  for (const mat of materials) {
    mat.dispose();
  }
}
