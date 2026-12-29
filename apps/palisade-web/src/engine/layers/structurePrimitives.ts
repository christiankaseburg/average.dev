import * as THREE from 'three';
import {
  formatWallVariantKey,
  type StructureDefinition,
  type WallConnectionProfile,
} from '@average.dev/palisade-shared';

const SOLID_EDGE_COLOR = '#111514';
export const HOVERED_STRUCTURE_EDGE_COLOR = '#ef4444';
export const SELECTED_STRUCTURE_EDGE_COLOR = '#f59e0b';

export type StructureHighlightState = 'none' | 'hovered' | 'selected';

export interface StructureBoxPartSpec {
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
 * connection profile (`isolated`, `end`, `straight`, `corner`, `tee`, `cross`).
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
 * (and per canonical wall connection variant).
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
