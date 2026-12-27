import * as THREE from 'three';
import type { StructureDefinition } from '@average.dev/palisade-shared';

const SOLID_EDGE_COLOR = '#111514';
export const HOVERED_STRUCTURE_EDGE_COLOR = '#ef4444';
export const SELECTED_STRUCTURE_EDGE_COLOR = '#f59e0b';

export type StructureHighlightState = 'none' | 'hovered' | 'selected';

interface StructureBoxPartSpec {
  width: number;
  height: number;
  depth: number;
  yCenter: number;
  color: string;
  xOffset: number;
  zOffset: number;
}

interface CachedPartResources {
  geometry: THREE.BoxGeometry;
  edgeGeometry: THREE.EdgesGeometry;
  material: THREE.MeshStandardMaterial;
  xOffset: number;
  yCenter: number;
  zOffset: number;
}

interface CachedStructureResources {
  parts: CachedPartResources[];
}

function makePart(
  width: number,
  height: number,
  depth: number,
  yCenter: number,
  color: string,
  xOffset = 0,
  zOffset = 0
): StructureBoxPartSpec {
  return { width, height, depth, yCenter, color, xOffset, zOffset };
}

function computeStructureBoxParts(def: StructureDefinition): StructureBoxPartSpec[] {
  const { width, height, depth } = def.dimensions;
  const { kind, primaryColor, accentColor } = def.primitive;

  switch (kind) {
    case 'wall_box': {
      const capHeight = Math.min(0.12, height * 0.12);
      const bodyHeight = Math.max(0.1, height - capHeight);
      return [
        makePart(width, bodyHeight, depth, bodyHeight / 2, primaryColor),
        makePart(width, capHeight, depth + 0.06, bodyHeight + capHeight / 2, accentColor),
      ];
    }

    case 'pillar_column': {
      const plinthHeight = Math.min(0.14, height * 0.15);
      const plinthSizeX = Math.min(def.gridFootprint.widthCells, width + 0.25);
      const plinthSizeZ = Math.min(def.gridFootprint.depthCells, depth + 0.25);
      const shaftHeight = Math.max(0.1, height - plinthHeight);
      return [
        makePart(plinthSizeX, plinthHeight, plinthSizeZ, plinthHeight / 2, accentColor),
        makePart(width, shaftHeight, depth, plinthHeight + shaftHeight / 2, primaryColor),
      ];
    }

    case 'gate_arch': {
      const pillarWidth = Math.max(0.28, width * 0.24);
      const lintelHeight = Math.max(0.32, height * 0.24);
      const pillarHeight = Math.max(0.2, height - lintelHeight);
      const sideOffset = width / 2 - pillarWidth / 2;
      return [
        makePart(pillarWidth, pillarHeight, depth, pillarHeight / 2, primaryColor, -sideOffset),
        makePart(pillarWidth, pillarHeight, depth, pillarHeight / 2, primaryColor, sideOffset),
        makePart(width, lintelHeight, depth + 0.08, pillarHeight + lintelHeight / 2, accentColor),
      ];
    }

    case 'tower_block':
    default: {
      const baseHeight = height * 0.72;
      const topHeight = height - baseHeight;
      const baseWidth = Math.max(0.2, width * 0.86);
      const baseDepth = Math.max(0.2, depth * 0.86);
      return [
        makePart(baseWidth, baseHeight, baseDepth, baseHeight / 2, primaryColor),
        makePart(width, topHeight, depth, baseHeight + topHeight / 2, accentColor),
      ];
    }
  }
}

/**
 * Shares solid structure BoxGeometry, EdgesGeometry, and Materials per StructureDefinition
 * so placing many instances allocates zero additional GPU buffers after the first of each type.
 */
export class StructureMeshResourceCache {
  private readonly cache = new Map<string, CachedStructureResources>();
  private readonly defaultEdgeMaterial = new THREE.LineBasicMaterial({
    color: SOLID_EDGE_COLOR,
  });
  private readonly hoveredEdgeMaterial = new THREE.LineBasicMaterial({
    color: HOVERED_STRUCTURE_EDGE_COLOR,
  });
  private readonly selectedEdgeMaterial = new THREE.LineBasicMaterial({
    color: SELECTED_STRUCTURE_EDGE_COLOR,
  });

  createInstance(def: StructureDefinition): THREE.Group {
    const resources = this.getOrCreateResources(def);
    const group = new THREE.Group();
    group.name = `StructureModel_${def.id}`;

    for (const part of resources.parts) {
      const partGroup = new THREE.Group();
      const mesh = new THREE.Mesh(part.geometry, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      partGroup.add(mesh);

      const edges = new THREE.LineSegments(part.edgeGeometry, this.defaultEdgeMaterial);
      edges.scale.setScalar(1.004);
      partGroup.add(edges);

      partGroup.position.set(part.xOffset, part.yCenter, part.zOffset);
      group.add(partGroup);
    }

    return group;
  }

  setHighlightState(group: THREE.Group, state: StructureHighlightState): void {
    const edgeMaterial = this.getEdgeMaterial(state);
    group.traverse((obj) => {
      if (obj instanceof THREE.LineSegments) {
        obj.material = edgeMaterial;
      }
    });
  }

  getCachedDefinitionCount(): number {
    return this.cache.size;
  }

  dispose(): void {
    for (const entry of this.cache.values()) {
      for (const part of entry.parts) {
        part.geometry.dispose();
        part.edgeGeometry.dispose();
        part.material.dispose();
      }
    }
    this.cache.clear();
    this.defaultEdgeMaterial.dispose();
    this.hoveredEdgeMaterial.dispose();
    this.selectedEdgeMaterial.dispose();
  }

  private getEdgeMaterial(state: StructureHighlightState): THREE.LineBasicMaterial {
    if (state === 'selected') {
      return this.selectedEdgeMaterial;
    }
    if (state === 'hovered') {
      return this.hoveredEdgeMaterial;
    }
    return this.defaultEdgeMaterial;
  }

  private getOrCreateResources(def: StructureDefinition): CachedStructureResources {
    const existing = this.cache.get(def.id);
    if (existing) {
      return existing;
    }

    const parts: CachedPartResources[] = computeStructureBoxParts(def).map((spec) => {
      const geometry = new THREE.BoxGeometry(spec.width, spec.height, spec.depth);
      const edgeGeometry = new THREE.EdgesGeometry(geometry);
      const material = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.78,
        metalness: 0.06,
        flatShading: true,
      });
      return {
        geometry,
        edgeGeometry,
        material,
        xOffset: spec.xOffset,
        yCenter: spec.yCenter,
        zOffset: spec.zOffset,
      };
    });

    const resources: CachedStructureResources = { parts };
    this.cache.set(def.id, resources);
    return resources;
  }
}

/**
 * Builds a standalone grounded (bottom flush at Y = 0) low-poly placeholder group
 * for a structure definition. Owned and disposed by the caller.
 */
export function createSolidStructureGroup(def: StructureDefinition): THREE.Group {
  const group = new THREE.Group();
  group.name = `StructureModel_${def.id}`;

  for (const spec of computeStructureBoxParts(def)) {
    const part = new THREE.Group();
    const geometry = new THREE.BoxGeometry(spec.width, spec.height, spec.depth);
    const material = new THREE.MeshStandardMaterial({
      color: spec.color,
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

    part.position.set(spec.xOffset, spec.yCenter, spec.zOffset);
    group.add(part);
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
