import * as THREE from 'three';
import { UV_MAP_CONFIG } from '@average.dev/palisade-shared';

const CHECKER_DARK = '#202124';
const CHECKER_LIGHT = '#2f3136';
const SUB_GRID_LINE = 'rgba(255, 255, 255, 0.07)';
const MAJOR_GRID_LINE = 'rgba(255, 255, 255, 0.2)';

/**
 * Generates a neutral, uniform Blender UV Editor-style checker grid CanvasTexture.
 * Used identically by both multiplayer Game rooms and the client-side Playground.
 */
export function createUvGridTexture(): THREE.CanvasTexture {
  const size = UV_MAP_CONFIG.textureSize;
  const cells = UV_MAP_CONFIG.gridSubdivisions;
  const cellSize = size / cells;
  const subCells = 4;
  const subSize = cellSize / subCells;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const totalSquares = cells * subCells;
    for (let row = 0; row < totalSquares; row += 1) {
      for (let col = 0; col < totalSquares; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? CHECKER_LIGHT : CHECKER_DARK;
        ctx.fillRect(col * subSize, row * subSize, subSize, subSize);
      }
    }

    // Subtle 1×1 unit grid lines
    ctx.strokeStyle = SUB_GRID_LINE;
    ctx.lineWidth = 1;
    for (let i = 1; i < totalSquares; i += 1) {
      const pos = i * subSize;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }

    // Crisp major tile grid lines (every 4×4 world units)
    ctx.strokeStyle = MAJOR_GRID_LINE;
    ctx.lineWidth = 2;
    for (let i = 1; i < cells; i += 1) {
      const pos = i * cellSize;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
