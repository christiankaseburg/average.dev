import * as THREE from 'three';
import {
  ALL_EQUIPMENT_SLOTS,
  EQUIPMENT_MESH_MAP,
  EQUIPMENT_SLOT_META,
  WEAPON_MESH_MAP,
  type EquipmentSlot,
} from '@average.dev/barrowfolk-shared';
import { extractStaticItemGroup } from './characterAssets';

type Listener = () => void;

let cachedSnapshot: Record<string, string> = {};
let hasBaked = false;
const listeners = new Set<Listener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeThumbnails(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCachedThumbnails(): Record<string, string> {
  return cachedSnapshot;
}

export function setThumbnailCacheForTest(next: Record<string, string>): void {
  cachedSnapshot = { ...next };
  hasBaked = Object.keys(next).length > 0;
  notifyListeners();
}

export function resetThumbnailCache(): void {
  cachedSnapshot = {};
  hasBaked = false;
  notifyListeners();
}

export interface ThumbnailItemEntry {
  key: string;
  label: string;
  category: 'weapon' | 'quiver' | 'armor' | 'clothing';
  meshNames: readonly string[];
}

export const THUMBNAIL_ITEM_ENTRIES: readonly ThumbnailItemEntry[] = [
  { key: 'sword', label: 'Sword', category: 'weapon', meshNames: WEAPON_MESH_MAP.sword },
  // Render only the Bow mesh (excluding default_arrow) so the icon fills the frame cleanly.
  { key: 'bow', label: 'Bow', category: 'weapon', meshNames: ['Bow'] },
  { key: 'hatchet', label: 'Hatchet', category: 'weapon', meshNames: WEAPON_MESH_MAP.hatchet },
  { key: 'pickaxe', label: 'Pickaxe', category: 'weapon', meshNames: WEAPON_MESH_MAP.pickaxe },
  ...ALL_EQUIPMENT_SLOTS.map((slot: EquipmentSlot): ThumbnailItemEntry => {
    const meta = EQUIPMENT_SLOT_META[slot];
    const category: ThumbnailItemEntry['category'] =
      slot === 'quiver' ? 'quiver' : meta.isArmor ? 'armor' : 'clothing';
    return {
      key: slot,
      label: meta.label,
      category,
      meshNames: EQUIPMENT_MESH_MAP[slot],
    };
  }),
];

export interface ThumbnailDisplayProfile {
  rotation: [number, number, number];
  zoom: number;
}

export const THUMBNAIL_BASE_PADDING = 1.22;

export const DEFAULT_THUMBNAIL_PROFILE: ThumbnailDisplayProfile = {
  rotation: [0.16, 0.32, 0],
  zoom: 1,
};

/**
 * Per-item orientation and zoom overrides for flat / Z-aligned GLB meshes so
 * every weapon and armor piece faces broadside and fills its 128x128 preview well.
 */
export const THUMBNAIL_DISPLAY_PROFILES: Readonly<
  Record<string, ThumbnailDisplayProfile>
> = {
  sword: { rotation: [0.18, 1.57, 0.79], zoom: 1.03 },
  bow: { rotation: [1.68, 0.36, 1.32], zoom: 1.2 },
  hatchet: { rotation: [0.18, 1.57, 0.68], zoom: 1.12 },
  pickaxe: { rotation: [0.18, 1.57, 0.68], zoom: 1.12 },
  quiver: { rotation: [0.16, 0.32, 0.12], zoom: 1.06 },
  bodyArmor: { rotation: [0.14, 0.32, 0], zoom: 1.02 },
  legArmor: { rotation: [0.16, 0.32, 0], zoom: 1.04 },
  belt: { rotation: [0.68, 0.35, 0], zoom: 1.02 },
  shoes: { rotation: [0.38, 0.58, 0], zoom: 1.02 },
};

export function getThumbnailDisplayProfile(key: string): ThumbnailDisplayProfile {
  const found = THUMBNAIL_DISPLAY_PROFILES[key] ?? DEFAULT_THUMBNAIL_PROFILE;
  return {
    rotation: [found.rotation[0], found.rotation[1], found.rotation[2]],
    zoom: found.zoom,
  };
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

export function formatSingleProfileExport(
  key: string,
  profile: ThumbnailDisplayProfile
): string {
  const [x, y, z] = profile.rotation;
  return `${key}: { rotation: [${round2(x)}, ${round2(y)}, ${round2(z)}], zoom: ${round2(profile.zoom)} },`;
}

export function formatAllProfilesExport(
  profiles: Readonly<Record<string, ThumbnailDisplayProfile>>
): string {
  const lines = THUMBNAIL_ITEM_ENTRIES.map((entry) => {
    const profile = profiles[entry.key] ?? getThumbnailDisplayProfile(entry.key);
    return `  ${formatSingleProfileExport(entry.key, profile)}`;
  });
  return `{\n${lines.join('\n')}\n}`;
}

/**
 * Renders transparent 128x128 PNG thumbnails of the actual Blender GLB weapon
 * and equipment meshes using a single temporary offscreen WebGLRenderer.
 */
export function generateItemThumbnails(
  browDrawScene: THREE.Object3D,
  swordScene: THREE.Object3D
): Record<string, string> {
  if (hasBaked) return cachedSnapshot;

  let renderer: THREE.WebGLRenderer | null = null;
  const nextCache: Record<string, string> = {};

  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(128, 128);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.35));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(2.2, 3.2, 3.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe2e8f0, 0.95);
    rimLight.position.set(-2.0, 1.2, -2.2);
    scene.add(rimLight);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    camera.position.set(0, 0, 5);
    camera.lookAt(0, 0, 0);

    const bounds = new THREE.Box3();
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();

    for (const entry of THUMBNAIL_ITEM_ENTRIES) {
      const group = extractStaticItemGroup(
        browDrawScene,
        swordScene,
        entry.meshNames,
        1.0
      );
      const inner = group.children[0];
      if (!inner || inner.children.length === 0) continue;

      // Center at true 3D centroid before applying display rotation.
      group.updateMatrixWorld(true);
      bounds.setFromObject(group);
      bounds.getCenter(center);
      group.position.sub(center);

      const profile = getThumbnailDisplayProfile(entry.key);
      const pivot = new THREE.Group();
      pivot.add(group);
      pivot.rotation.set(
        profile.rotation[0],
        profile.rotation[1],
        profile.rotation[2]
      );
      pivot.updateMatrixWorld(true);

      // Re-center after rotation and auto-fit the orthographic frustum using zoom.
      bounds.setFromObject(pivot);
      bounds.getCenter(center);
      bounds.getSize(size);
      pivot.position.sub(center);

      const halfExtent =
        (Math.max(size.x, size.y, 0.01) * 0.5 * THUMBNAIL_BASE_PADDING) /
        Math.max(0.25, profile.zoom);
      camera.left = -halfExtent;
      camera.right = halfExtent;
      camera.top = halfExtent;
      camera.bottom = -halfExtent;
      camera.updateProjectionMatrix();

      scene.add(pivot);
      renderer.render(scene, camera);
      nextCache[entry.key] = renderer.domElement.toDataURL('image/png');
      scene.remove(pivot);
    }

    cachedSnapshot = nextCache;
    hasBaked = true;
    notifyListeners();
  } catch {
    // Gracefully skip thumbnail baking when WebGL is unavailable (e.g., JSDOM tests).
  } finally {
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }

  return cachedSnapshot;
}
