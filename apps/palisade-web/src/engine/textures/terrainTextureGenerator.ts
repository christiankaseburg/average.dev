import * as THREE from 'three';
import type { MapDefinition } from '@average.dev/palisade-shared';
import { smoothstep } from '../utils/threeUtils';

const TERRAIN_TEXTURE_SIZE = 512;
const DEFAULT_GRASS_HEX = '#6f8746';
const DEFAULT_GRASS_DETAIL_HEX = '#5d7339';

function parseHexPacked(hex: string, fallback: number): number {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6) {
    return fallback;
  }
  const num = Number.parseInt(cleaned, 16);
  return Number.isFinite(num) ? num : fallback;
}

function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(0, 1, x - ix);
  const fz = smoothstep(0, 1, z - iz);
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

/**
 * Renders a map's paintable terrain surface grid (`ground.rows` + `palette`) into a
 * single bilinearly blended, noise-perturbed CanvasTexture with zero heap allocations
 * inside the 512×512 pixel loop.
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
    const invMargin = 1 / Math.max(1, ground.outerMargin);

    const defBasePacked = parseHexPacked(palette.G?.colorHex ?? DEFAULT_GRASS_HEX, 0x6f8746);
    const defDetailPacked = parseHexPacked(
      palette.G?.detailColorHex ?? DEFAULT_GRASS_DETAIL_HEX,
      0x5d7339
    );
    const defBaseR = (defBasePacked >> 16) & 255;
    const defBaseG = (defBasePacked >> 8) & 255;
    const defBaseB = defBasePacked & 255;
    const defDetailR = (defDetailPacked >> 16) & 255;
    const defDetailG = (defDetailPacked >> 8) & 255;
    const defDetailB = defDetailPacked & 255;

    // Precompute flat Float32Array RGB lookup tables for every terrain cell
    const totalCells = gridDim * gridDim;
    const cellR = new Float32Array(totalCells);
    const cellG = new Float32Array(totalCells);
    const cellB = new Float32Array(totalCells);
    const seedOffsetX = Math.round(seed % 17);
    const seedOffsetZ = Math.round(seed % 23);

    for (let gz = 0; gz < gridDim; gz += 1) {
      const rowStr = rows[gz] ?? '';
      for (let gx = 0; gx < gridDim; gx += 1) {
        const idx = gz * gridDim + gx;
        const code = rowStr[gx] ?? 'G';
        const entry = Object.prototype.hasOwnProperty.call(palette, code)
          ? palette[code]
          : undefined;
        if (!entry) {
          cellR[idx] = defBaseR;
          cellG[idx] = defBaseG;
          cellB[idx] = defBaseB;
          continue;
        }
        const bp = parseHexPacked(entry.colorHex, defBasePacked);
        const dp = parseHexPacked(entry.detailColorHex, defDetailPacked);
        const br = (bp >> 16) & 255;
        const bg = (bp >> 8) & 255;
        const bb = bp & 255;
        const dr = (dp >> 16) & 255;
        const dg = (dp >> 8) & 255;
        const db = dp & 255;
        const t = hash2D(gx * 3 + seedOffsetX, gz * 3 + seedOffsetZ, seed) * 0.24;
        cellR[idx] = br + (dr - br) * t;
        cellG[idx] = bg + (dg - bg) * t;
        cellB[idx] = bb + (db - bb) * t;
      }
    }

    const maxCell = gridDim - 1;
    const invTexSize = totalSize / TERRAIN_TEXTURE_SIZE;
    const invCellSize = 1 / cellSize;

    for (let py = 0; py < TERRAIN_TEXTURE_SIZE; py += 1) {
      const worldZ = (py + 0.5) * invTexSize - halfTotal;
      for (let px = 0; px < TERRAIN_TEXTURE_SIZE; px += 1) {
        const worldX = (px + 0.5) * invTexSize - halfTotal;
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
          const fx = (sampleX + halfPlayable) * invCellSize - 0.5;
          const fz = (sampleZ + halfPlayable) * invCellSize - 0.5;
          const x0 = Math.floor(fx);
          const z0 = Math.floor(fz);
          const tx = smoothstep(0, 1, fx - x0);
          const tz = smoothstep(0, 1, fz - z0);

          const cx0 = x0 < 0 ? 0 : x0 > maxCell ? maxCell : x0;
          const cx1 = x0 + 1 < 0 ? 0 : x0 + 1 > maxCell ? maxCell : x0 + 1;
          const cz0 = z0 < 0 ? 0 : z0 > maxCell ? maxCell : z0;
          const cz1 = z0 + 1 < 0 ? 0 : z0 + 1 > maxCell ? maxCell : z0 + 1;

          const i00 = cz0 * gridDim + cx0;
          const i10 = cz0 * gridDim + cx1;
          const i01 = cz1 * gridDim + cx0;
          const i11 = cz1 * gridDim + cx1;

          const topR = cellR[i00] + (cellR[i10] - cellR[i00]) * tx;
          const topG = cellG[i00] + (cellG[i10] - cellG[i00]) * tx;
          const topB = cellB[i00] + (cellB[i10] - cellB[i00]) * tx;
          const botR = cellR[i01] + (cellR[i11] - cellR[i01]) * tx;
          const botG = cellG[i01] + (cellG[i11] - cellG[i01]) * tx;
          const botB = cellB[i01] + (cellB[i11] - cellB[i01]) * tx;

          r = topR + (botR - topR) * tz;
          g = topG + (botG - topG) * tz;
          b = topB + (botB - topB) * tz;
        } else {
          const outerDist = Math.max(Math.abs(worldX), Math.abs(worldZ)) - halfPlayable;
          const shade = Math.max(0, Math.min(1, outerDist * invMargin)) * 0.7;
          r = defBaseR + (defDetailR - defBaseR) * shade;
          g = defBaseG + (defDetailG - defBaseG) * shade;
          b = defBaseB + (defDetailB - defBaseB) * shade;
        }

        const grain = (fbm2D(worldX * 0.85, worldZ * 0.85, seed + 101) - 0.5) * 14;
        const rr = r + grain;
        const gg = g + grain;
        const bb = b + grain;
        data[idx] = rr < 0 ? 0 : rr > 255 ? 255 : Math.round(rr);
        data[idx + 1] = gg < 0 ? 0 : gg > 255 ? 255 : Math.round(gg);
        data[idx + 2] = bb < 0 ? 0 : bb > 255 ? 255 : Math.round(bb);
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
