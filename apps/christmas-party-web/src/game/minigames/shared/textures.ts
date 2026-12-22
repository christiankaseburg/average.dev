import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

/** Small cached canvas textures shared by the course (disposed when the game canvas unmounts). */
const cache = new Map<string, Texture>();

function makeCanvas(width: number, height = width): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

function finish(canvas: HTMLCanvasElement): Texture {
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Diagonal red/white candy stripes (2 m per repeat when used with world-unit UVs). */
export function getCandyStripeTexture(): Texture | null {
  const hit = cache.get('stripes');
  if (hit) return hit;
  const made = makeCanvas(128);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = '#fbfbff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#d7263d';
  for (let i = -2; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 64, 0);
    ctx.lineTo(i * 64 + 32, 0);
    ctx.lineTo(i * 64 + 32 + 128, 128);
    ctx.lineTo(i * 64 + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const texture = finish(canvas);
  cache.set('stripes', texture);
  return texture;
}

/** Soft snow with pale blue dapples. */
export function getSnowTexture(): Texture | null {
  const hit = cache.get('snow');
  if (hit) return hit;
  const made = makeCanvas(128);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = '#f7fbff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(190, 215, 245, 0.16)';
  for (let i = 0; i < 9; i += 1) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    ctx.beginPath();
    ctx.arc(x, y, 5 + (i % 4) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(180, 210, 240, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1.5, 1.5, 125, 125);
  const texture = finish(canvas);
  cache.set('snow', texture);
  return texture;
}

/** Big bold label for arch signs ("START" / "FINISH"). */
export function getLabelTexture(text: string, background: string): Texture | null {
  const key = `label:${text}:${background}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(512, 128);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 92px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 68);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  cache.set(key, texture);
  return texture;
}

export function disposeCourseTextures(): void {
  cache.forEach((t) => t.dispose());
  cache.clear();
}
