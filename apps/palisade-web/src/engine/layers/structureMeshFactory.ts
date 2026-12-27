import * as THREE from 'three';
import type { StructureDefinition } from '@average.dev/palisade-shared';

const SOLID_EDGE_COLOR = '#111514';

function createBoxPart(
  width: number,
  height: number,
  depth: number,
  yCenter: number,
  color: string,
  xOffset = 0,
  zOffset = 0
): THREE.Group {
  const part = new THREE.Group();
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.78,
    metalness: 0.06,
    flatShading: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  part.add(mesh);

  const edgeGeometry = new THREE.EdgesGeometry(geometry);
  const edgeMaterial = new THREE.LineBasicMaterial({ color: SOLID_EDGE_COLOR });
  const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
  edges.scale.setScalar(1.004);
  part.add(edges);

  part.position.set(xOffset, yCenter, zOffset);
  return part;
}

/**
 * Builds a grounded (bottom flush at Y = 0) low-poly placeholder group for a structure definition.
 *
 * Future GLB replacement hook:
 * When `def.modelUrl` assets are introduced, load and normalize the GLB scene inside
 * `StructureLayer` (centered in X/Z, `minY = 0`) and fall back to this factory while loading
 * or when `modelUrl` is undefined.
 */
export function createSolidStructureGroup(def: StructureDefinition): THREE.Group {
  const group = new THREE.Group();
  group.name = `StructureModel_${def.id}`;
  const { width, height, depth } = def.dimensions;
  const { kind, primaryColor, accentColor } = def.primitive;

  switch (kind) {
    case 'wall_box': {
      const capHeight = Math.min(0.12, height * 0.12);
      const bodyHeight = Math.max(0.1, height - capHeight);
      group.add(createBoxPart(width, bodyHeight, depth, bodyHeight / 2, primaryColor));
      group.add(
        createBoxPart(
          width,
          capHeight,
          depth + 0.06,
          bodyHeight + capHeight / 2,
          accentColor
        )
      );
      break;
    }

    case 'pillar_column': {
      const plinthHeight = Math.min(0.14, height * 0.15);
      const plinthSizeX = Math.min(def.gridFootprint.widthCells, width + 0.25);
      const plinthSizeZ = Math.min(def.gridFootprint.depthCells, depth + 0.25);
      const shaftHeight = Math.max(0.1, height - plinthHeight);
      group.add(
        createBoxPart(plinthSizeX, plinthHeight, plinthSizeZ, plinthHeight / 2, accentColor)
      );
      group.add(
        createBoxPart(width, shaftHeight, depth, plinthHeight + shaftHeight / 2, primaryColor)
      );
      break;
    }

    case 'gate_arch': {
      const pillarWidth = Math.max(0.28, width * 0.24);
      const lintelHeight = Math.max(0.32, height * 0.24);
      const pillarHeight = Math.max(0.2, height - lintelHeight);
      const sideOffset = width / 2 - pillarWidth / 2;

      group.add(
        createBoxPart(pillarWidth, pillarHeight, depth, pillarHeight / 2, primaryColor, -sideOffset)
      );
      group.add(
        createBoxPart(pillarWidth, pillarHeight, depth, pillarHeight / 2, primaryColor, sideOffset)
      );
      group.add(
        createBoxPart(width, lintelHeight, depth + 0.08, pillarHeight + lintelHeight / 2, accentColor)
      );
      break;
    }

    case 'tower_block':
    default: {
      const baseHeight = height * 0.72;
      const topHeight = height - baseHeight;
      const baseWidth = Math.max(0.2, width * 0.86);
      const baseDepth = Math.max(0.2, depth * 0.86);
      group.add(createBoxPart(baseWidth, baseHeight, baseDepth, baseHeight / 2, primaryColor));
      group.add(createBoxPart(width, topHeight, depth, baseHeight + topHeight / 2, accentColor));
      break;
    }
  }

  return group;
}

/**
 * Generates a stylized blue/red wireframe preview group from a structure definition,
 * including a translucent fill, wireframe shell, crisp edges, and a ground grid-cell outline.
 */
export function createWireframeStructureGroup(
  def: StructureDefinition,
  colorHex: string
): THREE.Group {
  const source = createSolidStructureGroup(def);
  source.updateMatrixWorld(true);

  const preview = new THREE.Group();
  preview.name = `BuildPreview_${def.id}`;

  const rootInverse = new THREE.Matrix4().copy(source.matrixWorld).invert();
  const fillMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    wireframe: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.95,
  });

  const relMatrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  source.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) {
      return;
    }
    const geometry = obj.geometry.clone();
    relMatrix.multiplyMatrices(rootInverse, obj.matrixWorld);
    relMatrix.decompose(pos, quat, scl);

    const fillMesh = new THREE.Mesh(geometry, fillMat);
    fillMesh.position.copy(pos);
    fillMesh.quaternion.copy(quat);
    fillMesh.scale.copy(scl);
    preview.add(fillMesh);

    const wireMesh = new THREE.Mesh(geometry, wireMat);
    wireMesh.position.copy(pos);
    wireMesh.quaternion.copy(quat);
    wireMesh.scale.copy(scl);
    preview.add(wireMesh);

    const edgesGeometry = new THREE.EdgesGeometry(geometry, 24);
    const edges = new THREE.LineSegments(edgesGeometry, edgeMat);
    edges.position.copy(pos);
    edges.quaternion.copy(quat);
    edges.scale.copy(scl);
    preview.add(edges);
  });

  disposeObject3DResources(source);

  // Add subtle ground footprint outline so snapped grid squares are immediately clear.
  const footprintPlane = new THREE.PlaneGeometry(
    def.gridFootprint.widthCells,
    def.gridFootprint.depthCells
  );
  const footprintEdges = new THREE.EdgesGeometry(footprintPlane);
  footprintPlane.dispose();

  const footprintLine = new THREE.LineSegments(footprintEdges, edgeMat);
  footprintLine.rotation.x = -Math.PI / 2;
  footprintLine.position.y = 0.025;
  footprintLine.name = `BuildFootprint_${def.id}`;
  preview.add(footprintLine);

  return preview;
}

/**
 * Updates all wireframe preview materials in place without rebuilding geometry buffers.
 */
export function updateWireframeGroupColor(group: THREE.Group, colorHex: string): void {
  const seen = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) && !(obj instanceof THREE.LineSegments)) {
      return;
    }
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of materials) {
      if (seen.has(mat)) {
        continue;
      }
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

/**
 * Deduplicates and disposes geometries and materials owned by a Three.js Object3D subtree.
 */
export function disposeObject3DResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) && !(obj instanceof THREE.LineSegments)) {
      return;
    }
    if (obj.geometry) {
      geometries.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat) {
        materials.add(mat);
      }
    }
  });

  for (const geometry of geometries) {
    geometry.dispose();
  }
  for (const material of materials) {
    material.dispose();
  }
}
