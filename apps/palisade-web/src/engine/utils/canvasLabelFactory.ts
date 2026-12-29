import * as THREE from 'three';

/**
 * Renders crisp text (optionally inside a dark rounded pill) onto an offscreen canvas texture.
 */
export function createCanvasTextTexture(
  text: string,
  color: string,
  fontSize = 36,
  withPill = false
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
  if (withPill) {
    const measured = Math.min(canvas.width - 28, Math.ceil(ctx.measureText(text).width) + 40);
    const pillX = Math.round((canvas.width - measured) / 2);
    ctx.fillStyle = 'rgba(20, 22, 26, 0.84)';
    ctx.beginPath();
    ctx.roundRect(pillX, 10, measured, canvas.height - 20, 18);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
  ctx.fillText(text, canvas.width / 2 + 2, canvas.height / 2 + 2);
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Bounded LRU cache of shared CanvasTextures so static nameplates and repeated
 * floating damage numbers avoid allocating or redrawing canvases on every hit.
 */
export class CanvasLabelTextureCache {
  private readonly cache = new Map<string, THREE.CanvasTexture>();

  constructor(private readonly maxEntries = 64) {}

  get size(): number {
    return this.cache.size;
  }

  getOrCreate(
    key: string,
    text: string,
    color: string,
    fontSize = 36,
    withPill = false
  ): THREE.CanvasTexture | null {
    const existing = this.cache.get(key);
    if (existing) {
      // Refresh LRU insertion order
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }
    const texture = createCanvasTextTexture(text, color, fontSize, withPill);
    if (!texture) {
      return null;
    }
    if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.get(oldestKey)?.dispose();
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, texture);
    return texture;
  }

  dispose(): void {
    for (const tex of this.cache.values()) {
      tex.dispose();
    }
    this.cache.clear();
  }
}
