import * as THREE from 'three';
import type { MapDefinition, TerrainBrushPaletteEntry } from '@average.dev/palisade-shared';

const TERRAIN_TEXTURE_SIZE = 1024;
const DEFAULT_GRASS_HEX = '#6f8746';
const DEFAULT_GRASS_DETAIL_HEX = '#5d7339';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(hex: string, fallback: Rgb = { r: 111, g: 135, b: 70 }): Rgb {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6) {
    return fallback;
  }
  const num = Number.parseInt(cleaned, 16);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);
  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);
  const top = a + (b - a) * fx;
  const bot = c + (d - c) * fx;
  return top + (bot - top) * fz;
}

function fbm2D(x: number, z: number, seed: number): number {
  return (
    valueNoise2D(x, z, seed) * 0.6 +
    valueNoise2D(x * 2.1, z * 2.1, seed + 31) * 0.28 +
    valueNoise2D(x * 4.3, z * 4.3, seed + 79) * 0.12
  );
}

function samplePaletteColor(
  palette: Readonly<Record<string, TerrainBrushPaletteEntry>>,
  parsedBase: Readonly<Record<string, Rgb>>,
  parsedDetail: Readonly<Record<string, Rgb>>,
  rows: readonly string[],
  gridDim: number,
  gx: number,
  gz: number,
  seed: number,
  fallbackBase: Rgb,
  fallbackDetail: Rgb
): Rgb {
  const row = Math.max(0, Math.min(gridDim - 1, gz));
  const col = Math.max(0, Math.min(gridDim - 1, gx));
  const code = rows[row]?.[col] ?? 'G';
  if (!Object.prototype.hasOwnProperty.call(palette, code)) {
    return fallbackBase;
  }
  const base = parsedBase[code] ?? fallbackBase;
  const detail = parsedDetail[code] ?? fallbackDetail;
  const micro = hash2D(gx * 3 + Math.round(seed % 17), gz * 3 + Math.round(seed % 23), seed);
  const t = micro * 0.24;
  return {
    r: base.r + (detail.r - base.r) * t,
    g: base.g + (detail.g - base.g) * t,
    b: base.b + (detail.b - base.b) * t,
  };
}

/**
 * Renders a map's paintable terrain surface grid (`ground.rows` + `palette`) into a
 * single bilinearly blended, noise-perturbed CanvasTexture so grass/dirt/trail transitions
 * read organically with zero hard tile seams and only 1 draw call for the ground plane.
 */
export function createPaintedTerrainTexture(map: MapDefinition): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TERRAIN_TEXTURE_SIZE;
  canvas.height = TERRAIN_TEXTURE_SIZE;

  const ctx = canvas.getContext?.('2d') ?? null;
  if (ctx) {
    const img = ctx.createImageData(TERRAIN_TEXTURE_SIZE, TERRAIN_TEXTURE_SIZE);
    const data = img.data;
    const { ground, playableSize } = map;
    const totalSize = playableSize + ground.outerMargin * 2;
    const halfTotal = totalSize / 2;
    const halfPlayable = playableSize / 2;
    const cellSize = ground.terrainCellSize ?? 2;
    const rows = ground.rows ?? [];
    const gridDim = rows.length;
    const seed = ground.noiseSeed ?? 1337;
    const palette = ground.palette ?? {};

    const defaultBase = parseHexColor(palette.G?.colorHex ?? DEFAULT_GRASS_HEX);
    const defaultDetail = parseHexColor(palette.G?.detailColorHex ?? DEFAULT_GRASS_DETAIL_HEX);
    const parsedBase: Record<string, Rgb> = {};
    const parsedDetail: Record<string, Rgb> = {};
    for (const key of Object.keys(palette)) {
      parsedBase[key] = parseHexColor(palette[key].colorHex, defaultBase);
      parsedDetail[key] = parseHexColor(palette[key].detailColorHex, defaultDetail);
    }

    for (let py = 0; py < TERRAIN_TEXTURE_SIZE; py += 1) {
      const worldZ = ((py + 0.5) / TERRAIN_TEXTURE_SIZE) * totalSize - halfTotal;
      for (let px = 0; px < TERRAIN_TEXTURE_SIZE; px += 1) {
        const worldX = ((px + 0.5) / TERRAIN_TEXTURE_SIZE) * totalSize - halfTotal;
        const idx = (py * TERRAIN_TEXTURE_SIZE + px) * 4;

        const edgeJitter = (fbm2D(worldX * 0.24, worldZ * 0.24, seed) - 0.5) * 1.6;
        const sampleX = worldX + edgeJitter;
        const sampleZ = worldZ + edgeJitter;

        let r: number;
        let g: number;
        let b: number;

        if (
          gridDim > 0 &&
          Math.abs(sampleX) <= halfPlayable + 2 &&
          Math.abs(sampleZ) <= halfPlayable + 2
        ) {
          const fx = (sampleX + halfPlayable) / cellSize - 0.5;
          const fz = (sampleZ + halfPlayable) / cellSize - 0.5;
          const x0 = Math.floor(fx);
          const z0 = Math.floor(fz);
          const tx = smoothstep(fx - x0);
          const tz = smoothstep(fz - z0);

          const c00 = samplePaletteColor(palette, parsedBase, parsedDetail, rows, gridDim, x0, z0, seed, defaultBase, defaultDetail);
          const c10 = samplePaletteColor(palette, parsedBase, parsedDetail, rows, gridDim, x0 + 1, z0, seed, defaultBase, defaultDetail);
          const c01 = samplePaletteColor(palette, parsedBase, parsedDetail, rows, gridDim, x0, z0 + 1, seed, defaultBase, defaultDetail);
          const c11 = samplePaletteColor(palette, parsedBase, parsedDetail, rows, gridDim, x0 + 1, z0 + 1, seed, defaultBase, defaultDetail);

          const topR = c00.r + (c10.r - c00.r) * tx;
          const topG = c00.g + (c10.g - c00.g) * tx;
          const topB = c00.b + (c10.b - c00.b) * tx;
          const botR = c01.r + (c11.r - c01.r) * tx;
          const botG = c01.g + (c11.g - c01.g) * tx;
          const botB = c01.b + (c11.b - c01.b) * tx;

          r = topR + (botR - topR) * tz;
          g = topG + (botG - topG) * tz;
          b = topB + (botB - topB) * tz;
        } else {
          // Outer wilderness meadow skirt slightly darker toward treeline edge
          const outerDist = Math.max(Math.abs(worldX), Math.abs(worldZ)) - halfPlayable;
          const shade = Math.max(0, Math.min(1, outerDist / Math.max(1, ground.outerMargin)));
          r = defaultBase.r + (defaultDetail.r - defaultBase.r) * shade * 0.7;
          g = defaultBase.g + (defaultDetail.g - defaultBase.g) * shade * 0.7;
          b = defaultBase.b + (defaultDetail.b - defaultBase.b) * shade * 0.7;
        }

        // Subtle high-frequency painted speckle so ground stays lively under flat sunlight
        const grain = (fbm2D(worldX * 0.85, worldZ * 0.85, seed + 101) - 0.5) * 14;
        data[idx] = Math.max(0, Math.min(255, Math.round(r + grain)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g + grain)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(b + grain)));
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
