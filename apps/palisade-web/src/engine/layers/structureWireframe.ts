import * as THREE from 'three';
import type {
  StructureDefinition,
  StructureGridFootprint,
  WallConnectionProfile,
} from '@average.dev/palisade-shared';
import { disposeObject3DResources } from '../utils/threeUtils';
import { createSolidStructureGroup } from './structurePrimitives';

interface WireframeBuildOptions {
  fillOpacity: number;
  wireOpacity: number;
  includeMeshEdges: boolean;
  footprintName: string;
}

function buildWireframeGroupFromObject(
  source: THREE.Object3D,
  colorHex: string,
  footprint: StructureGridFootprint,
  name: string,
  options: WireframeBuildOptions
): THREE.Group {
  source.updateMatrixWorld(true);

  const preview = new THREE.Group();
  preview.name = name;

  const rootInverse = new THREE.Matrix4().copy(source.matrixWorld).invert();
  const fillMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: options.fillOpacity,
    depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    wireframe: true,
    transparent: true,
    opacity: options.wireOpacity,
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

    if (options.includeMeshEdges) {
      const edgesGeometry = new THREE.EdgesGeometry(geometry, 24);
      const edges = new THREE.LineSegments(edgesGeometry, edgeMat);
      edges.position.copy(pos);
      edges.quaternion.copy(quat);
      edges.scale.copy(scl);
      preview.add(edges);
    }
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
  footprintLine.name = options.footprintName;
  preview.add(footprintLine);

  return preview;
}

/**
 * Generates a stylized blue/emerald/red wireframe preview group from a structure definition,
 * including translucent fill, wireframe shell, crisp edges, and ground footprint outline.
 */
export function createWireframeStructureGroup(
  def: StructureDefinition,
  colorHex: string,
  wallConnection?: WallConnectionProfile
): THREE.Group {
  const source = createSolidStructureGroup(def, wallConnection);
  const preview = buildWireframeGroupFromObject(
    source,
    colorHex,
    def.gridFootprint,
    `BuildPreview_${def.id}`,
    {
      fillOpacity: 0.18,
      wireOpacity: 0.42,
      includeMeshEdges: true,
      footprintName: `BuildFootprint_${def.id}`,
    }
  );
  disposeObject3DResources(source);
  return preview;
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
  return buildWireframeGroupFromObject(source, colorHex, footprint, name, {
    fillOpacity: 0.22,
    wireOpacity: 0.45,
    includeMeshEdges: false,
    footprintName: `${name}_Footprint`,
  });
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
