/**
 * Logical asset keys → URLs, resolved through `public/assets/models/manifest.json`.
 *
 * Gameplay and UI code only ever refer to logical keys (e.g. `character_santa`). Replacing a
 * development model with a polished one means replacing the file in the asset pipeline; no code
 * changes. If a key is missing the consumer must render a primitive placeholder.
 */
export interface ManifestEntry {
  file: string;
  type: 'model' | 'thumbnail';
  bytes?: number;
}

export interface AssetManifest {
  version: number;
  assets: Record<string, ManifestEntry>;
}

export function resolveModelsBasePath(raw?: string): string {
  const trimmed: string = raw?.trim() ?? '';
  if (!trimmed) return '/assets/models/';
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

const BASE_PATH: string = resolveModelsBasePath(import.meta.env.VITE_MODELS_BASE_URL);

let manifest: AssetManifest | null = null;
let loadPromise: Promise<AssetManifest | null> | null = null;
const listeners = new Set<() => void>();

export function setManifestForTests(value: AssetManifest | null): void {
  manifest = value;
  loadPromise = null;
  listeners.forEach((l) => l());
}

export function loadAssetManifest(): Promise<AssetManifest | null> {
  if (manifest) return Promise.resolve(manifest);
  if (!loadPromise) {
    loadPromise = fetch(`${BASE_PATH}manifest.json`)
      .then((res) => (res.ok ? (res.json() as Promise<AssetManifest>) : null))
      .catch(() => null)
      .then((value) => {
        manifest = value;
        listeners.forEach((l) => l());
        return value;
      });
  }
  return loadPromise;
}

/** Returns the URL for a logical asset key, or null if the manifest/key is not available. */
export function getAssetUrl(key: string): string | null {
  const entry = manifest?.assets[key];
  return entry ? `${BASE_PATH}${entry.file}` : null;
}

export function hasAsset(key: string): boolean {
  return Boolean(manifest?.assets[key]);
}

export function subscribeManifest(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getManifestSnapshot(): AssetManifest | null {
  return manifest;
}
