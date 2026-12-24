import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';

/**
 * Name tags are canvas-texture sprites (NOT drei <Html>): one cached texture per
 * (name, accent, self) combination, zero DOM per player.
 */
const WIDTH = 320;
const HEIGHT = 80;
const MAX_TEXT_WIDTH = 214;

const cache = new Map<string, CanvasTexture>();

export function nameTagKey(name: string, accent: string, isSelf: boolean): string {
  return `${isSelf ? 1 : 0}|${accent}|${name}`;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw(ctx: CanvasRenderingContext2D, name: string, accent: string, isSelf: boolean): void {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  roundedRect(ctx, 4, 8, WIDTH - 8, HEIGHT - 16, 26);
  ctx.fillStyle = 'rgba(18, 28, 66, 0.78)';
  ctx.fill();
  ctx.lineWidth = isSelf ? 5 : 3;
  ctx.strokeStyle = isSelf ? '#ffd34d' : 'rgba(255,255,255,0.6)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(46, HEIGHT / 2, 17, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  let size = 36;
  const family = 'Fredoka, "Baloo 2", system-ui, sans-serif';
  ctx.font = `700 ${size}px ${family}`;
  while (size > 16 && ctx.measureText(name).width > MAX_TEXT_WIDTH) {
    size -= 2;
    ctx.font = `700 ${size}px ${family}`;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, 76, HEIGHT / 2 + 2);
}

/** Cached name tag texture, or null when 2D canvas is unavailable (tests / odd browsers). */
export function getNameTagTexture(name: string, accent: string, isSelf: boolean): CanvasTexture | null {
  const key = nameTagKey(name, accent, isSelf);
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, name, accent, isSelf);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  cache.set(key, texture);
  return texture;
}

export function disposeNameTagTextures(): void {
  cache.forEach((t) => t.dispose());
  cache.clear();
}

export const NAME_TAG_ASPECT = WIDTH / HEIGHT;
