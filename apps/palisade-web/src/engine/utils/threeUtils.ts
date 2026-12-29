import * as THREE from 'three';

export interface InstancedMeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export interface WebGLRendererOptions {
  maxPixelRatio?: number;
  toneMappingExposure?: number;
  shadowMapType?: THREE.ShadowMapType;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) {
    return x >= edge1 ? 1 : 0;
  }
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Exponentially damps `current` toward `target` across the shortest circular angle delta.
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + delta * (1 - Math.exp(-lambda * dt));
}

/**
 * Returns true when an event target is an editable input element where hotkeys should be ignored.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Looks up a socket or rig node by exact name, falling back to Three.js's
 * PropertyBinding.sanitizeNodeName() form because GLTFLoader strips `.` and `:`
 * (e.g. `HandSocket.R` -> `HandSocketR`, `mixamorig:Head` -> `mixamorigHead`).
 */
export function findRigNode(
  root: THREE.Object3D,
  name: string
): THREE.Object3D | undefined {
  const exact = root.getObjectByName(name);
  if (exact) {
    return exact;
  }
  const sanitized = THREE.PropertyBinding.sanitizeNodeName(name);
  if (sanitized !== name) {
    return root.getObjectByName(sanitized);
  }
  return undefined;
}

/**
 * Deduplicates and disposes geometries and materials owned by a Three.js Object3D subtree.
 * Geometries flagged with `userData.palisadeSharedGeometry === true` are skipped.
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

/**
 * Creates a standardized ACES-filmic WebGLRenderer attached to `container`.
 */
export function createWebGLRenderer(
  container: HTMLElement,
  options: WebGLRendererOptions = {}
): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  const maxPixelRatio = options.maxPixelRatio ?? 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = options.shadowMapType ?? THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options.toneMappingExposure ?? 1.05;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);
  return renderer;
}
