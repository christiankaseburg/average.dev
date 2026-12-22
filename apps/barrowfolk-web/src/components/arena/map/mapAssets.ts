import * as THREE from 'three';
import type { MapPropId, MapTileId } from '@average.dev/barrowfolk-shared';

export type MapAssetId =
  | MapTileId
  | MapPropId
  | 'olive_tree'
  | 'olive_stump'
  | 'limestone_boulder'
  | 'boulder_rubble'
  | 'wall_junction_pillar';

export type MapAssetCategory =
  | 'tile'
  | 'resource'
  | 'border'
  | 'prop'
  | 'structure';

export interface MapAssetDefinition {
  id: MapAssetId;
  label: string;
  category: MapAssetCategory;
  targetWidth: number;
  targetDepth: number;
  targetHeight: number;
  groundAlign: 'top' | 'bottom';
  modelUrl?: string;
  description: string;
}

export interface InstancedMeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export interface MapInstanceTransform {
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
  scale?: number;
}

export const MAP_ASSET_DEFINITIONS: readonly MapAssetDefinition[] = [
  {
    id: 'tile_limestone_plaza',
    label: 'Limestone Plaza Tile',
    category: 'tile',
    targetWidth: 2.0,
    targetDepth: 2.0,
    targetHeight: 0.12,
    groundAlign: 'top',
    modelUrl: '/assets/models/map/TileLimestonePlaza.glb',
    description: '2m × 2m sunbaked Greek limestone courtyard flagstone tile.',
  },
  {
    id: 'tile_cobble_path',
    label: 'Cobble Path Tile',
    category: 'tile',
    targetWidth: 2.0,
    targetDepth: 2.0,
    targetHeight: 0.12,
    groundAlign: 'top',
    modelUrl: '/assets/models/map/TileCobblePath.glb',
    description: '2m × 2m ochre dirt road inlaid with limestone cobblestones.',
  },
  {
    id: 'tile_resource_ground',
    label: 'Resource Clearing Tile',
    category: 'tile',
    targetWidth: 2.0,
    targetDepth: 2.0,
    targetHeight: 0.12,
    groundAlign: 'top',
    modelUrl: '/assets/models/map/TileResourceGround.glb',
    description: '2m × 2m dry Mediterranean olive-earth clearing pad under groves.',
  },
  {
    id: 'tile_meadow_grass',
    label: 'Meadow Grass Tile',
    category: 'tile',
    targetWidth: 2.0,
    targetDepth: 2.0,
    targetHeight: 0.12,
    groundAlign: 'top',
    modelUrl: '/assets/models/map/TileMeadowGrass.glb',
    description: '2m × 2m Mediterranean olive-green meadow grass ground tile.',
  },
  {
    id: 'olive_tree',
    label: 'Olive Tree',
    category: 'resource',
    targetWidth: 2.6,
    targetDepth: 2.6,
    targetHeight: 4.2,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/OliveTree.glb',
    description: 'Live wood resource node (4.2m H, 0.55m solid trunk collider).',
  },
  {
    id: 'olive_stump',
    label: 'Olive Tree Stump',
    category: 'resource',
    targetWidth: 0.85,
    targetDepth: 0.85,
    targetHeight: 0.6,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/OliveStump.glb',
    description: 'Depleted wood node (0.6m H, blocks walking, arrows pass over).',
  },
  {
    id: 'limestone_boulder',
    label: 'Limestone Boulder',
    category: 'resource',
    targetWidth: 1.9,
    targetDepth: 1.7,
    targetHeight: 1.45,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/LimestoneBoulder.glb',
    description: 'Live stone resource node (1.45m H, 0.9m solid collider).',
  },
  {
    id: 'boulder_rubble',
    label: 'Limestone Rubble',
    category: 'resource',
    targetWidth: 1.4,
    targetDepth: 1.3,
    targetHeight: 0.35,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/BoulderRubble.glb',
    description: 'Depleted stone node (0.35m H, blocks walking, arrows pass over).',
  },
  {
    id: 'border_cliff',
    label: 'Perimeter Border Cliff',
    category: 'border',
    targetWidth: 4.0,
    targetDepth: 1.5,
    targetHeight: 2.4,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/BorderCliff.glb',
    description: '4m modular coastal limestone cliff with ruined parapet.',
  },
  {
    id: 'border_cliff_corner',
    label: 'Border Cliff Corner',
    category: 'border',
    targetWidth: 1.575,
    targetDepth: 1.575,
    targetHeight: 2.08,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/BorderCliffCorner.glb',
    description: 'Seamless 90° mitered corner cliff sealing perimeter wall joints.',
  },
  {
    id: 'ruin_pillar',
    label: 'Broken Doric Pillar',
    category: 'prop',
    targetWidth: 1.1,
    targetDepth: 1.1,
    targetHeight: 3.0,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/RuinPillar.glb',
    description: 'Landmark Doric marble column on plinth (0.55m solid collider).',
  },
  {
    id: 'olive_shrub',
    label: 'Olive Shrub',
    category: 'prop',
    targetWidth: 1.0,
    targetDepth: 1.0,
    targetHeight: 0.55,
    groundAlign: 'bottom',
    description: 'Low non-blocking Mediterranean foliage cluster.',
  },
  {
    id: 'wall_junction_pillar',
    label: 'Wall Junction Pillar',
    category: 'structure',
    targetWidth: 0.52,
    targetDepth: 0.52,
    targetHeight: 2.04,
    groundAlign: 'bottom',
    modelUrl: '/assets/models/map/WallJunctionPillar.glb',
    description: 'Corner/joint pillar automatically sealing 45° and 90° wall seams.',
  },
];

export const MAP_ASSET_REGISTRY: Readonly<Record<MapAssetId, MapAssetDefinition>> =
  Object.fromEntries(
    MAP_ASSET_DEFINITIONS.map((def) => [def.id, def])
  ) as Record<MapAssetId, MapAssetDefinition>;

export const PUBLISHED_MAP_MODEL_URLS: readonly string[] = Array.from(
  new Set(
    MAP_ASSET_DEFINITIONS.map((def) => def.modelUrl).filter(
      (url): url is string => Boolean(url)
    )
  )
);

function makeFlatMaterial(
  color: string,
  roughness = 0.9,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
  });
}

function translatePart(
  geometry: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number
): THREE.BufferGeometry {
  geometry.translate(x, y, z);
  return geometry;
}

function rotateAndTranslate(
  geometry: THREE.BufferGeometry,
  rx: number,
  ry: number,
  rz: number,
  x: number,
  y: number,
  z: number
): THREE.BufferGeometry {
  geometry.rotateX(rx);
  geometry.rotateY(ry);
  geometry.rotateZ(rz);
  geometry.translate(x, y, z);
  return geometry;
}

/**
 * Unpacks quantized / normalized integer attributes (e.g. KHR_mesh_quantization
 * Int16 positions/normals) into standard Float32Arrays before applying world or
 * normalization matrices, preventing Three.js from truncating transformed
 * coordinates back into [-1, 1].
 */
function dequantizeVectorAttribute(
  geometry: THREE.BufferGeometry,
  attributeName: string
): void {
  const attr = geometry.getAttribute(attributeName);
  if (!attr) return;
  if (
    !(attr instanceof THREE.InterleavedBufferAttribute) &&
    attr.array instanceof Float32Array &&
    !attr.normalized
  ) {
    return;
  }

  const next = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i += 1) {
    next[i * attr.itemSize] = attr.getX(i);
    if (attr.itemSize >= 2) next[i * attr.itemSize + 1] = attr.getY(i);
    if (attr.itemSize >= 3) next[i * attr.itemSize + 2] = attr.getZ(i);
    if (attr.itemSize >= 4) next[i * attr.itemSize + 3] = attr.getW(i);
  }
  geometry.setAttribute(
    attributeName,
    new THREE.BufferAttribute(next, attr.itemSize, false)
  );
}

/**
 * Extracts mesh parts from a loaded GLB scene and bakes canonical scale and
 * `top` / `bottom` Y=0 grounding directly into cloned BufferGeometries for
 * zero-overhead THREE.InstancedMesh rendering.
 */
export function extractNormalizedInstancedMeshParts(
  source: THREE.Object3D,
  def: MapAssetDefinition
): InstancedMeshPart[] {
  source.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(source);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  bounds.getCenter(center);
  bounds.getSize(size);

  const safeW = Math.max(size.x, 0.01);
  const safeD = Math.max(size.z, 0.01);
  const safeH = Math.max(size.y, 0.01);

  const scaleVec =
    def.category === 'tile'
      ? new THREE.Vector3(
          def.targetWidth / safeW,
          def.targetHeight / safeH,
          def.targetDepth / safeD
        )
      : def.category === 'border'
        ? (() => {
            const uniform = def.targetWidth / safeW;
            return new THREE.Vector3(uniform, uniform, uniform);
          })()
        : (() => {
            const uniform = def.targetHeight / safeH;
            return new THREE.Vector3(uniform, uniform, uniform);
          })();

  const anchorY = def.groundAlign === 'top' ? bounds.max.y : bounds.min.y;
  const rootInverse = new THREE.Matrix4().copy(source.matrixWorld).invert();
  const normalizeMatrix = new THREE.Matrix4()
    .makeScale(scaleVec.x, scaleVec.y, scaleVec.z)
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -anchorY, -center.z));

  const parts: InstancedMeshPart[] = [];
  const localMatrix = new THREE.Matrix4();

  source.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const geom = obj.geometry.clone();
    dequantizeVectorAttribute(geom, 'position');
    dequantizeVectorAttribute(geom, 'normal');
    dequantizeVectorAttribute(geom, 'tangent');
    localMatrix.multiplyMatrices(rootInverse, obj.matrixWorld);
    geom.applyMatrix4(localMatrix);
    geom.applyMatrix4(normalizeMatrix);
    geom.computeBoundingBox();
    geom.computeBoundingSphere();

    const mat = Array.isArray(obj.material)
      ? obj.material[0]?.clone() ?? makeFlatMaterial('#c7b89c')
      : obj.material.clone();
    parts.push({ geometry: geom, material: mat });
  });

  return parts;
}

function seatPartsFlushAtGround(
  parts: InstancedMeshPart[],
  groundAlign: 'top' | 'bottom'
): InstancedMeshPart[] {
  if (groundAlign !== 'bottom' || parts.length === 0) {
    return parts;
  }
  const bounds = new THREE.Box3();
  for (const part of parts) {
    part.geometry.computeBoundingBox();
    if (part.geometry.boundingBox) {
      bounds.union(part.geometry.boundingBox);
    }
  }
  if (Number.isFinite(bounds.min.y) && Math.abs(bounds.min.y) > 1e-4) {
    const shiftY = -bounds.min.y;
    for (const part of parts) {
      part.geometry.translate(0, shiftY, 0);
      part.geometry.computeBoundingBox();
      part.geometry.computeBoundingSphere();
    }
  }
  return parts;
}

/**
 * Generates stylized flat-shaded Mediterranean low-poly fallback geometry
 * matching each canonical asset's exact meter footprint and grounding rules.
 */
export function createProceduralMapParts(id: MapAssetId): InstancedMeshPart[] {
  const def = MAP_ASSET_REGISTRY[id];
  const parts = buildRawProceduralMapParts(id);
  return seatPartsFlushAtGround(parts, def.groundAlign);
}

function buildRawProceduralMapParts(id: MapAssetId): InstancedMeshPart[] {
  switch (id) {
    case 'tile_limestone_plaza': {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(1.98, 0.08, 1.98), 0, -0.025, 0),
          material: makeFlatMaterial('#dfd4be', 0.92),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(1.76, 0.02, 1.76), 0, 0.012, 0),
          material: makeFlatMaterial('#cbbda2', 0.95),
        },
      ];
    }

    case 'tile_cobble_path': {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(2.0, 0.07, 2.0), 0, -0.023, 0),
          material: makeFlatMaterial('#b99768', 0.96),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(0.56, 0.02, 0.42), -0.45, 0.011, -0.35),
          material: makeFlatMaterial('#cfc2a8', 0.92),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(0.52, 0.02, 0.46), 0.38, 0.011, 0.25),
          material: makeFlatMaterial('#c4b596', 0.92),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(0.36, 0.02, 0.3), -0.1, 0.011, 0.55),
          material: makeFlatMaterial('#d6cab2', 0.92),
        },
      ];
    }

    case 'tile_resource_ground': {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(1.98, 0.06, 1.98), 0, -0.02, 0),
          material: makeFlatMaterial('#8e9453', 0.97),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(1.1, 0.018, 0.95), 0.15, 0.008, -0.1),
          material: makeFlatMaterial('#9c8d64', 0.97),
        },
      ];
    }

    case 'tile_meadow_grass': {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(1.99, 0.08, 1.99), 0, -0.032, 0),
          material: makeFlatMaterial('#6e8247', 0.97),
        },
      ];
    }

    case 'olive_tree': {
      return [
        {
          geometry: translatePart(new THREE.CylinderGeometry(0.24, 0.36, 2.1, 7), 0, 1.05, 0),
          material: makeFlatMaterial('#6b4c32', 0.92),
        },
        {
          geometry: translatePart(new THREE.DodecahedronGeometry(1.18, 0), 0, 2.85, 0),
          material: makeFlatMaterial('#537039', 0.88),
        },
        {
          geometry: translatePart(new THREE.DodecahedronGeometry(0.86, 0), 0.62, 2.45, 0.3),
          material: makeFlatMaterial('#658644', 0.88),
        },
        {
          geometry: translatePart(new THREE.DodecahedronGeometry(0.78, 0), -0.55, 2.6, -0.35),
          material: makeFlatMaterial('#4c6835', 0.88),
        },
        {
          geometry: translatePart(new THREE.DodecahedronGeometry(0.68, 0), 0.08, 3.62, -0.1),
          material: makeFlatMaterial('#73944e', 0.86),
        },
      ];
    }

    case 'olive_stump': {
      return [
        {
          geometry: translatePart(new THREE.CylinderGeometry(0.32, 0.44, 0.56, 7), 0, 0.28, 0),
          material: makeFlatMaterial('#6b4c32', 0.92),
        },
        {
          geometry: translatePart(new THREE.CylinderGeometry(0.3, 0.31, 0.06, 7), 0, 0.57, 0),
          material: makeFlatMaterial('#c49f6c', 0.88),
        },
      ];
    }

    case 'limestone_boulder': {
      return [
        {
          geometry: rotateAndTranslate(
            new THREE.DodecahedronGeometry(0.88, 0),
            0.15,
            0.4,
            0.1,
            -0.08,
            0.68,
            0
          ),
          material: makeFlatMaterial('#bfb49f', 0.93),
        },
        {
          geometry: rotateAndTranslate(
            new THREE.DodecahedronGeometry(0.52, 0),
            0.45,
            1.1,
            0.2,
            0.55,
            0.42,
            0.26
          ),
          material: makeFlatMaterial('#a89e8c', 0.94),
        },
      ];
    }

    case 'boulder_rubble': {
      return [
        {
          geometry: rotateAndTranslate(
            new THREE.DodecahedronGeometry(0.34, 0),
            0.3,
            0.6,
            0.1,
            -0.25,
            0.17,
            0.15
          ),
          material: makeFlatMaterial('#aba291', 0.95),
        },
        {
          geometry: rotateAndTranslate(
            new THREE.DodecahedronGeometry(0.26, 0),
            0.5,
            1.3,
            0.2,
            0.32,
            0.13,
            -0.18
          ),
          material: makeFlatMaterial('#c4baa7', 0.95),
        },
        {
          geometry: rotateAndTranslate(
            new THREE.DodecahedronGeometry(0.2, 0),
            0.2,
            0.9,
            0.4,
            0.05,
            0.1,
            0.36
          ),
          material: makeFlatMaterial('#8f887d', 0.95),
        },
      ];
    }

    case 'border_cliff': {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(4.0, 1.9, 1.45), 0, 0.95, 0),
          material: makeFlatMaterial('#9c907d', 0.95),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(3.96, 0.55, 0.85), 0, 2.15, -0.22),
          material: makeFlatMaterial('#cfc2aa', 0.92),
        },
      ];
    }

    case 'border_cliff_corner': {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(1.56, 1.88, 1.56), 0, 0.94, 0),
          material: makeFlatMaterial('#9c907d', 0.95),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(1.48, 0.45, 1.48), 0, 1.96, 0),
          material: makeFlatMaterial('#cfc2aa', 0.92),
        },
      ];
    }

    case 'ruin_pillar': {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(1.1, 0.36, 1.1), 0, 0.18, 0),
          material: makeFlatMaterial('#cbbda4', 0.92),
        },
        {
          geometry: translatePart(new THREE.CylinderGeometry(0.38, 0.44, 2.38, 8), 0, 1.55, 0),
          material: makeFlatMaterial('#e5dac4', 0.88),
        },
        {
          geometry: rotateAndTranslate(
            new THREE.BoxGeometry(0.68, 0.24, 0.68),
            0.14,
            0.35,
            -0.12,
            0,
            2.82,
            0
          ),
          material: makeFlatMaterial('#d6c9b0', 0.9),
        },
      ];
    }

    case 'olive_shrub': {
      return [
        {
          geometry: translatePart(new THREE.DodecahedronGeometry(0.38, 0), 0, 0.27, 0),
          material: makeFlatMaterial('#5f7d43', 0.9),
        },
        {
          geometry: translatePart(new THREE.DodecahedronGeometry(0.28, 0), 0.32, 0.2, 0.16),
          material: makeFlatMaterial('#6f8f4e', 0.9),
        },
        {
          geometry: translatePart(new THREE.DodecahedronGeometry(0.25, 0), -0.28, 0.19, -0.14),
          material: makeFlatMaterial('#506a38', 0.9),
        },
      ];
    }

    case 'wall_junction_pillar':
    default: {
      return [
        {
          geometry: translatePart(new THREE.BoxGeometry(0.46, 1.76, 0.46), 0, 0.88, 0),
          material: makeFlatMaterial('#d4cfc5', 0.9),
        },
        {
          geometry: translatePart(new THREE.BoxGeometry(0.52, 0.28, 0.52), 0, 1.9, 0),
          material: makeFlatMaterial('#a4462a', 0.82),
        },
      ];
    }
  }
}

export function disposeInstancedParts(parts: readonly InstancedMeshPart[]): void {
  const seenGeom = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  for (const part of parts) {
    if (!seenGeom.has(part.geometry)) {
      seenGeom.add(part.geometry);
      part.geometry.dispose();
    }
    if (!seenMat.has(part.material)) {
      seenMat.add(part.material);
      part.material.dispose();
    }
  }
}
