import * as THREE from 'three';

export interface InstancedMeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

function makePart(
  geometry: THREE.BufferGeometry,
  color: string,
  roughness = 0.88
): InstancedMeshPart {
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.04,
    flatShading: true,
  });
  return { geometry, material };
}

/**
 * Lightweight procedural low-poly fallback geometry used before GLB map assets finish
 * downloading. Owned and disposed by MapLayer once GLBs upgrade the instanced batch.
 */
export function createMapObjectFallbackParts(objectId: string): InstancedMeshPart[] {
  switch (objectId) {
    case 'tree_olive': {
      const trunk = new THREE.CylinderGeometry(0.22, 0.38, 2.5, 6);
      trunk.translate(0, 1.25, 0);
      const canopy = new THREE.DodecahedronGeometry(1.55, 0);
      canopy.scale(1.15, 0.82, 1.05);
      canopy.translate(0, 3.65, 0);
      return [makePart(trunk, '#5e432c'), makePart(canopy, '#6f8646')];
    }
    case 'tree_pine': {
      const trunk = new THREE.CylinderGeometry(0.16, 0.32, 2.4, 6);
      trunk.translate(0, 1.2, 0);
      const cone = new THREE.ConeGeometry(1.4, 3.6, 7);
      cone.translate(0, 3.8, 0);
      return [makePart(trunk, '#543a24'), makePart(cone, '#3f5e3b')];
    }
    case 'tree_stump': {
      const stump = new THREE.CylinderGeometry(0.3, 0.44, 0.65, 7);
      stump.translate(0, 0.325, 0);
      return [makePart(stump, '#694a30')];
    }
    case 'rock_boulder': {
      const geo = new THREE.DodecahedronGeometry(0.95, 0);
      geo.scale(1.05, 0.78, 0.92);
      geo.translate(0, 0.68, 0);
      return [makePart(geo, '#8d8679', 0.94)];
    }
    case 'stone_rubble': {
      const geo = new THREE.DodecahedronGeometry(0.42, 0);
      geo.scale(1.3, 0.45, 1.0);
      geo.translate(0, 0.16, 0);
      return [makePart(geo, '#948d7e', 0.94)];
    }
    case 'ruin_pillar': {
      const geo = new THREE.CylinderGeometry(0.38, 0.46, 2.9, 8);
      geo.translate(0, 1.45, 0);
      return [makePart(geo, '#cfc5b2', 0.86)];
    }
    case 'olive_shrub': {
      const geo = new THREE.DodecahedronGeometry(0.45, 0);
      geo.scale(1.15, 0.75, 1.0);
      geo.translate(0, 0.32, 0);
      return [makePart(geo, '#667d3f')];
    }
    case 'grass_tuft': {
      const geo = new THREE.ConeGeometry(0.28, 0.35, 5);
      geo.translate(0, 0.175, 0);
      return [makePart(geo, '#7a944a')];
    }
    case 'stone_path_slab': {
      const geo = new THREE.CylinderGeometry(0.62, 0.68, 0.05, 6);
      geo.translate(0, 0.025, 0);
      return [makePart(geo, '#bfb49e', 0.94)];
    }
    case 'border_cliff':
    default: {
      const geo = new THREE.BoxGeometry(4.0, 2.6, 1.6);
      geo.translate(0, 1.3, 0);
      return [makePart(geo, '#8f8576', 0.94)];
    }
  }
}

/**
 * Extracts cloned BufferGeometries (with node-local transforms baked in) paired with
 * the cached GLTF materials so InstancedMesh can render them safely without mutating
 * or disposing AssetManager templates.
 */
export function extractAssetInstancedParts(sceneRoot: THREE.Object3D): {
  parts: InstancedMeshPart[];
  ownedGeometries: THREE.BufferGeometry[];
} {
  sceneRoot.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(sceneRoot.matrixWorld).invert();
  const parts: InstancedMeshPart[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const localMatrix = new THREE.Matrix4();

  sceneRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) {
      return;
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) {
      return;
    }
    const clonedGeo = obj.geometry.clone();
    localMatrix.multiplyMatrices(rootInverse, obj.matrixWorld);
    clonedGeo.applyMatrix4(localMatrix);
    parts.push({ geometry: clonedGeo, material: mat });
    ownedGeometries.push(clonedGeo);
  });

  return { parts, ownedGeometries };
}
