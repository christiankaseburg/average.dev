import * as THREE from 'three';
import {
  formatWallVariantKey,
  type StructureDefinition,
  type StructureGridFootprint,
  type WallConnectionProfile,
} from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';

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

    case 'gate_frame': {
      const postW = 0.24;
      const postX = Math.max(0.2, width / 2 - postW / 2);
      const lintelH = 0.24;
      const doorH = Math.max(0.5, height - lintelH);
      return [
        makePart(postW, height, depth, height / 2, accentColor, -postX, 0),
        makePart(postW, height, depth, height / 2, accentColor, postX, 0),
        makePart(width, lintelH, depth + 0.04, height - lintelH / 2, accentColor, 0, 0),
        makePart(Math.max(0.2, width - postW * 2), doorH, depth * 0.55, doorH / 2, primaryColor, 0, 0),
      ];
    }

    case 'keep_citadel': {
      const baseH = height * 0.62;
      const parapetH = height * 0.14;
      const roofH = Math.max(0.2, height - baseH - parapetH);
      return [
        makePart(width * 0.9, baseH, depth * 0.9, baseH / 2, primaryColor),
        makePart(width, parapetH, depth, baseH + parapetH / 2, primaryColor),
        makePart(width * 0.82, roofH, depth * 0.82, baseH + parapetH + roofH / 2, accentColor),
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

interface WallSpanMetrics {
  depth: number;
  bodyHeight: number;
  capHeight: number;
  capDepth: number;
  postSize: number;
  postHalf: number;
  postCapSize: number;
  postCapHalf: number;
  postShaftHeight: number;
  postCapHeight: number;
  primaryColor: string;
  accentColor: string;
}

function pushPost(
  parts: StructureBoxPartSpec[],
  metrics: WallSpanMetrics,
  xOffset: number,
  zOffset: number
): void {
  parts.push(
    makePart(
      metrics.postSize,
      metrics.postShaftHeight,
      metrics.postSize,
      metrics.postShaftHeight / 2,
      metrics.primaryColor,
      xOffset,
      zOffset
    ),
    makePart(
      metrics.postCapSize,
      metrics.postCapHeight,
      metrics.postCapSize,
      metrics.postShaftHeight + metrics.postCapHeight / 2,
      metrics.accentColor,
      xOffset,
      zOffset
    )
  );
}

function pushXSpan(
  parts: StructureBoxPartSpec[],
  metrics: WallSpanMetrics,
  xMin: number,
  xMax: number
): void {
  const span = xMax - xMin;
  if (span <= 0.001) {
    return;
  }
  const cx = (xMin + xMax) / 2;
  parts.push(
    makePart(span, metrics.bodyHeight, metrics.depth, metrics.bodyHeight / 2, metrics.primaryColor, cx, 0),
    makePart(
      span,
      metrics.capHeight,
      metrics.capDepth,
      metrics.bodyHeight + metrics.capHeight / 2,
      metrics.accentColor,
      cx,
      0
    )
  );
}

function pushZSpan(
  parts: StructureBoxPartSpec[],
  metrics: WallSpanMetrics,
  zMin: number,
  zMax: number
): void {
  const span = zMax - zMin;
  if (span <= 0.001) {
    return;
  }
  const cz = (zMin + zMax) / 2;
  parts.push(
    makePart(metrics.depth, metrics.bodyHeight, span, metrics.bodyHeight / 2, metrics.primaryColor, 0, cz),
    makePart(
      metrics.capDepth,
      metrics.capHeight,
      span,
      metrics.bodyHeight + metrics.capHeight / 2,
      metrics.accentColor,
      0,
      cz
    )
  );
}

/**
 * Generates non-overlapping Age of Empires-style modular wall box parts for a canonical
 * connection profile (`isolated`, `end`, `straight`, `corner`, `tee`, `cross`), including
 * raised corner/end posts and local-axis inset bridging to adjacent pillars/towers.
 */
export function computeWallVariantBoxParts(
  def: StructureDefinition,
  profile: WallConnectionProfile
): StructureBoxPartSpec[] {
  const { width, height, depth } = def.dimensions;
  const { primaryColor, accentColor } = def.primitive;
  const capHeight = Math.min(0.12, height * 0.12);
  const bodyHeight = Math.max(0.1, height - capHeight);
  const postSize = Math.min(width * 0.52, depth + 0.08);
  const postCapSize = Math.min(width * 0.58, postSize + 0.06);
  const metrics: WallSpanMetrics = {
    depth,
    bodyHeight,
    capHeight,
    capDepth: depth + 0.06,
    postSize,
    postHalf: postSize / 2,
    postCapSize,
    postCapHalf: postCapSize / 2,
    postShaftHeight: height,
    postCapHeight: Math.min(0.14, height * 0.12),
    primaryColor,
    accentColor,
  };

  const halfCell = width / 2;
  const { north, east, south, west } = profile.localInsets;
  const parts: StructureBoxPartSpec[] = [];

  switch (profile.shape) {
    case 'isolated':
      pushXSpan(parts, metrics, -halfCell, halfCell);
      return parts;

    case 'straight':
      pushXSpan(parts, metrics, -halfCell - west, halfCell + east);
      return parts;

    case 'end': {
      const xPost = -halfCell + metrics.postCapHalf;
      pushPost(parts, metrics, xPost, 0);
      pushXSpan(parts, metrics, xPost + metrics.postHalf, halfCell + east);
      return parts;
    }

    case 'corner':
      pushPost(parts, metrics, 0, 0);
      pushXSpan(parts, metrics, metrics.postHalf, halfCell + east);
      pushZSpan(parts, metrics, metrics.postHalf, halfCell + south);
      return parts;

    case 'tee':
      pushPost(parts, metrics, 0, 0);
      pushXSpan(parts, metrics, metrics.postHalf, halfCell + east);
      pushZSpan(parts, metrics, metrics.postHalf, halfCell + south);
      pushXSpan(parts, metrics, -halfCell - west, -metrics.postHalf);
      return parts;

    case 'cross':
    default:
      pushPost(parts, metrics, 0, 0);
      pushZSpan(parts, metrics, -halfCell - north, -metrics.postHalf);
      pushXSpan(parts, metrics, metrics.postHalf, halfCell + east);
      pushZSpan(parts, metrics, metrics.postHalf, halfCell + south);
      pushXSpan(parts, metrics, -halfCell - west, -metrics.postHalf);
      return parts;
  }
}

/**
 * Shares solid structure BoxGeometry, EdgesGeometry, and Materials per StructureDefinition
 * (and per canonical wall connection variant) so placing many instances allocates zero
 * additional GPU buffers after the first of each variant.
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

  createInstance(
    def: StructureDefinition,
    wallConnection?: WallConnectionProfile
  ): THREE.Group {
    const cacheKey = wallConnection
      ? formatWallVariantKey(def.id, wallConnection)
      : def.id;
    const resources = this.getOrCreateResources(def, cacheKey, wallConnection);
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

  getEdgeMaterial(state: StructureHighlightState): THREE.LineBasicMaterial {
    if (state === 'selected') {
      return this.selectedEdgeMaterial;
    }
    if (state === 'hovered') {
      return this.hoveredEdgeMaterial;
    }
    return this.defaultEdgeMaterial;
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

  private getOrCreateResources(
    def: StructureDefinition,
    cacheKey: string,
    wallConnection?: WallConnectionProfile
  ): CachedStructureResources {
    const existing = this.cache.get(cacheKey);
    if (existing) {
      return existing;
    }

    const specs = wallConnection
      ? computeWallVariantBoxParts(def, wallConnection)
      : computeStructureBoxParts(def);
    const parts: CachedPartResources[] = specs.map((spec) => {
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
    this.cache.set(cacheKey, resources);
    return resources;
  }
}

/**
 * Builds a standalone grounded (bottom flush at Y = 0) low-poly placeholder group
 * for a structure definition. Owned and disposed by the caller.
 */
export function createSolidStructureGroup(
  def: StructureDefinition,
  wallConnection?: WallConnectionProfile
): THREE.Group {
  const group = new THREE.Group();
  group.name = `StructureModel_${def.id}`;
  const specs = wallConnection
    ? computeWallVariantBoxParts(def, wallConnection)
    : computeStructureBoxParts(def);

  for (const spec of specs) {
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
 * Generates a stylized blue/emerald/red wireframe preview group from a structure definition,
 * including a translucent fill, wireframe shell, crisp edges, and a ground grid-cell outline.
 */
export function createWireframeStructureGroup(
  def: StructureDefinition,
  colorHex: string,
  wallConnection?: WallConnectionProfile
): THREE.Group {
  const source = createSolidStructureGroup(def, wallConnection);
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
    if (obj.geometry && obj.geometry.userData?.palisadeSharedGeometry !== true) {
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

export interface AssembledModelGroup {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Creates a hidden slightly-expanded bounding-box outline for GLB hover/selection highlights
 * without cloning or mutating shared mesh materials.
 */
export function createHighlightOutline(
  bounds: THREE.Box3,
  material: THREE.LineBasicMaterial
): THREE.LineSegments {
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);

  const boxGeometry = new THREE.BoxGeometry(
    Math.max(0.1, size.x) * 1.02,
    Math.max(0.1, size.y) * 1.02,
    Math.max(0.1, size.z) * 1.02
  );
  const edgesGeometry = new THREE.EdgesGeometry(boxGeometry);
  boxGeometry.dispose();

  const outline = new THREE.LineSegments(edgesGeometry, material);
  outline.position.copy(center);
  outline.visible = false;
  outline.userData.isHighlightOutline = true;
  return outline;
}

/**
 * Builds a translucent wireframe preview from an assembled GLB object without expensive
 * per-triangle EdgesGeometry passes, cloning geometries so preview disposal never frees
 * shared AssetManager buffers.
 */
export function createWireframeFromObject(
  source: THREE.Object3D,
  colorHex: string,
  footprint: StructureGridFootprint,
  name: string
): THREE.Group {
  source.updateMatrixWorld(true);

  const preview = new THREE.Group();
  preview.name = name;

  const rootInverse = new THREE.Matrix4().copy(source.matrixWorld).invert();
  const fillMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.22,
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
  });

  const footprintPlane = new THREE.PlaneGeometry(
    footprint.widthCells,
    footprint.depthCells
  );
  const footprintEdges = new THREE.EdgesGeometry(footprintPlane);
  footprintPlane.dispose();

  const footprintLine = new THREE.LineSegments(footprintEdges, edgeMat);
  footprintLine.rotation.x = -Math.PI / 2;
  footprintLine.position.y = 0.025;
  footprintLine.name = `${name}_Footprint`;
  preview.add(footprintLine);

  return preview;
}

const ARM_BASE_WIDTH = 0.5;
const ARM_INNER_OFFSET = 0.18;

export interface StructurePieceSpec {
  assetKey: string;
  posX: number;
  posZ: number;
  rotY: number;
  scaleX: number;
}

/**
 * Pure layout solver returning the modular GLB piece transforms for a structure
 * (either single-model or AoE wall kit with straight/arm/post pieces).
 * Returns null if the structure has no GLB asset configuration.
 */
export function computeStructurePieceSpecs(
  def: StructureDefinition,
  wallProfile?: WallConnectionProfile
): StructurePieceSpec[] | null {
  if (def.wallAssetKeys) {
    const shape = wallProfile?.shape ?? 'isolated';
    const insets = wallProfile?.localInsets ?? { north: 0, east: 0, south: 0, west: 0 };

    if (shape === 'isolated' || shape === 'straight') {
      const west = shape === 'straight' ? insets.west : 0;
      const east = shape === 'straight' ? insets.east : 0;
      const span = 1.0 + west + east;
      return [
        {
          assetKey: def.wallAssetKeys.straight,
          posX: (east - west) / 2,
          posZ: 0,
          rotY: 0,
          scaleX: span,
        },
      ];
    }

    const postKey = def.wallAssetKeys.post ?? def.wallAssetKeys.straight;
    const armKey = def.wallAssetKeys.arm ?? def.wallAssetKeys.straight;
    const armBaseWidth = def.wallAssetKeys.arm ? ARM_BASE_WIDTH : 1.0;

    const makeArm = (
      dir: 'north' | 'east' | 'south' | 'west',
      inset: number
    ): StructurePieceSpec => {
      const start = dir === 'east' || dir === 'south' ? ARM_INNER_OFFSET : -0.5 - inset;
      const end = dir === 'east' || dir === 'south' ? 0.5 + inset : -ARM_INNER_OFFSET;
      const span = Math.max(0.05, end - start);
      const center = (start + end) / 2;
      const scaleX = span / armBaseWidth;
      if (dir === 'east') {
        return { assetKey: armKey, posX: center, posZ: 0, rotY: 0, scaleX };
      }
      if (dir === 'west') {
        return { assetKey: armKey, posX: center, posZ: 0, rotY: Math.PI, scaleX };
      }
      if (dir === 'south') {
        return { assetKey: armKey, posX: 0, posZ: center, rotY: -Math.PI / 2, scaleX };
      }
      return { assetKey: armKey, posX: 0, posZ: center, rotY: Math.PI / 2, scaleX };
    };

    if (shape === 'end') {
      const span = Math.max(0.1, 0.58 + insets.east);
      return [
        { assetKey: postKey, posX: -0.26, posZ: 0, rotY: 0, scaleX: 1 },
        {
          assetKey: armKey,
          posX: (-0.08 + 0.5 + insets.east) / 2,
          posZ: 0,
          rotY: 0,
          scaleX: span / armBaseWidth,
        },
      ];
    }

    const pieces: StructurePieceSpec[] = [
      { assetKey: postKey, posX: 0, posZ: 0, rotY: 0, scaleX: 1 },
    ];
    if (shape === 'cross') {
      pieces.push(makeArm('north', insets.north));
    }
    if (shape === 'corner' || shape === 'tee' || shape === 'cross') {
      pieces.push(makeArm('east', insets.east));
      pieces.push(makeArm('south', insets.south));
    }
    if (shape === 'tee' || shape === 'cross') {
      pieces.push(makeArm('west', insets.west));
    }
    return pieces;
  }

  if (!def.assetKey) {
    return null;
  }
  return [{ assetKey: def.assetKey, posX: 0, posZ: 0, rotY: 0, scaleX: 1 }];
}

/**
 * Attempts to assemble a GLB model group for a structure (either single-model or modular
 * AoE wall kit with straight/arm/post pieces). Returns null if any required asset is not
 * yet loaded in AssetManager.
 */
export function tryCreateStructureModelGroup(
  def: StructureDefinition,
  wallProfile: WallConnectionProfile | undefined,
  instantiateAsset: (key: string) => InstantiatedModelAsset | null
): AssembledModelGroup | null {
  const pieces = computeStructurePieceSpecs(def, wallProfile);
  if (!pieces || pieces.length === 0) {
    return null;
  }

  const instances: InstantiatedModelAsset[] = [];
  const cleanup = (): void => {
    for (const inst of instances) {
      inst.dispose();
    }
  };

  const group = new THREE.Group();
  group.name = `StructureModel_${def.id}`;

  for (const piece of pieces) {
    const inst = instantiateAsset(piece.assetKey);
    if (!inst) {
      cleanup();
      return null;
    }
    instances.push(inst);
    inst.root.position.set(piece.posX, 0, piece.posZ);
    inst.root.rotation.y = piece.rotY;
    inst.root.scale.x = piece.scaleX;
    group.add(inst.root);
  }

  return { group, dispose: cleanup };
}
