import * as THREE from 'three';
import type { MapDeckTextureSpec } from '@average.dev/palisade-shared';

export interface AncientStoneDeckTextures {
  readonly colorMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean.length === 6 ? clean : 'cfc5b2', 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function createFallbackTexture(color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext?.('2d') ?? null;
  if (ctx) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 4, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates seamless 1024×1024 procedural color + bump textures for ancient circular
 * flagstone duel decks featuring a carved golden-ochre sun medallion and concentric
 * fitted stone rings with mortar seams, tonal variation, and outer-rim moss shading.
 */
export function createAncientStoneDeckTextures(
  spec: MapDeckTextureSpec
): AncientStoneDeckTextures {
  const size = 1024;
  const primaryHex = spec.primaryStoneHex ?? '#cfc5b2';
  const secondaryHex = spec.secondaryStoneHex ?? '#bdb29c';
  const accentGoldHex = spec.accentGoldHex ?? '#c89e4e';
  const mossHex = spec.mossTintHex ?? '#677f40';

  if (typeof document === 'undefined') {
    const tex = createFallbackTexture(primaryHex);
    return { colorMap: tex, bumpMap: tex.clone() };
  }

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext?.('2d') ?? null;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext?.('2d') ?? null;

  if (!ctx || !bCtx) {
    const colorMap = new THREE.CanvasTexture(colorCanvas);
    colorMap.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    return { colorMap, bumpMap };
  }

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;
  const rng = seededRandom(7331);
  const primaryRgb = hexToRgb(primaryHex);
  const secondaryRgb = hexToRgb(secondaryHex);
  const mossRgb = hexToRgb(mossHex);
  const mortarRgb = mixRgb(secondaryRgb, [72, 62, 50], 0.58);

  // Base limestone mortar fill
  ctx.fillStyle = `rgb(${mortarRgb[0]}, ${mortarRgb[1]}, ${mortarRgb[2]})`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  // Concentric fitted flagstone rings from outer rim inward
  const ringSpecs = [
    { rIn: 0.78, rOut: 0.995, count: 30, stagger: 0.0 },
    { rIn: 0.58, rOut: 0.775, count: 24, stagger: 0.13 },
    { rIn: 0.40, rOut: 0.575, count: 18, stagger: 0.07 },
    { rIn: 0.255, rOut: 0.395, count: 12, stagger: 0.21 },
  ];

  for (const ring of ringSpecs) {
    const r0 = ring.rIn * maxR + 2.5;
    const r1 = ring.rOut * maxR - 2.5;
    const step = (Math.PI * 2) / ring.count;
    const gapRad = 0.011 / Math.max(0.32, ring.rIn);

    for (let i = 0; i < ring.count; i += 1) {
      const a0 = i * step + ring.stagger + gapRad;
      const a1 = (i + 1) * step + ring.stagger - gapRad;
      const toneT = rng();
      const rgb = mixRgb(primaryRgb, secondaryRgb, toneT * 0.85);
      const lift = Math.round((rng() - 0.5) * 14);
      const rC = Math.max(0, Math.min(255, rgb[0] + lift));
      const gC = Math.max(0, Math.min(255, rgb[1] + lift));
      const bC = Math.max(0, Math.min(255, rgb[2] + lift));

      ctx.fillStyle = `rgb(${rC}, ${gC}, ${bC})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r1, a0, a1);
      ctx.arc(cx, cy, r0, a1, a0, true);
      ctx.closePath();
      ctx.fill();

      // Subtle bevel edge highlight on inner sun-facing edge
      const bVal = Math.round(188 + (rng() - 0.5) * 38);
      bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r1, a0, a1);
      bCtx.arc(cx, cy, r0, a1, a0, true);
      bCtx.closePath();
      bCtx.fill();
    }
  }

  // Central carved sanctuary medallion slab
  const medR = 0.25 * maxR;
  ctx.fillStyle = primaryHex;
  ctx.beginPath();
  ctx.arc(cx, cy, medR, 0, Math.PI * 2);
  ctx.fill();
  bCtx.fillStyle = '#d4d4d4';
  bCtx.beginPath();
  bCtx.arc(cx, cy, medR, 0, Math.PI * 2);
  bCtx.fill();

  // Golden-ochre inlaid concentric compass rings & 8 sun rays
  const drawInlayRing = (radiusNorm: number, widthPx: number, alpha: number) => {
    ctx.save();
    ctx.strokeStyle = accentGoldHex;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = widthPx;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusNorm * maxR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    bCtx.strokeStyle = '#5c5c5c';
    bCtx.lineWidth = widthPx + 2;
    bCtx.beginPath();
    bCtx.arc(cx, cy, radiusNorm * maxR, 0, Math.PI * 2);
    bCtx.stroke();
  };

  drawInlayRing(0.778, 8, 0.72);
  drawInlayRing(0.578, 6, 0.65);
  drawInlayRing(0.248, 10, 0.88);
  drawInlayRing(0.18, 5, 0.78);
  drawInlayRing(0.08, 6, 0.85);

  // Carved radial sun-crest ticks between inner rings
  ctx.save();
  ctx.strokeStyle = accentGoldHex;
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const isCardinal = i % 2 === 0;
    ctx.globalAlpha = isCardinal ? 0.82 : 0.55;
    ctx.lineWidth = isCardinal ? 8 : 5;
    const rStart = (isCardinal ? 0.085 : 0.11) * maxR;
    const rEnd = (isCardinal ? 0.24 : 0.175) * maxR;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rStart, cy + Math.sin(ang) * rStart);
    ctx.lineTo(cx + Math.cos(ang) * rEnd, cy + Math.sin(ang) * rEnd);
    ctx.stroke();
  }
  // Subtle rune tick marks around the medallion perimeter
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 32; i += 1) {
    const ang = (i / 32) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (0.195 * maxR), cy + Math.sin(ang) * (0.195 * maxR));
    ctx.lineTo(cx + Math.cos(ang) * (0.228 * maxR), cy + Math.sin(ang) * (0.228 * maxR));
    ctx.stroke();
  }
  ctx.restore();

  // Organic weathered limestone grain speckles
  for (let i = 0; i < 2400; i += 1) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * maxR;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    const r = 1 + rng() * 2.8;
    const dark = rng() > 0.5;
    ctx.fillStyle = dark ? 'rgba(65, 56, 46, 0.08)' : 'rgba(255, 250, 238, 0.09)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft outer rim ambient occlusion + hints of creeping olive moss
  const rimGrad = ctx.createRadialGradient(cx, cy, maxR * 0.80, cx, cy, maxR);
  rimGrad.addColorStop(0, 'rgba(72, 62, 48, 0.0)');
  rimGrad.addColorStop(0.75, 'rgba(72, 62, 48, 0.14)');
  rimGrad.addColorStop(1, 'rgba(48, 42, 34, 0.34)');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 28; i += 1) {
    const ang = rng() * Math.PI * 2;
    const dist = maxR * (0.91 + rng() * 0.08);
    const rx = cx + Math.cos(ang) * dist;
    const ry = cy + Math.sin(ang) * dist;
    const rad = 10 + rng() * 24;
    const mossGrad = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    mossGrad.addColorStop(0, `rgba(${mossRgb[0]}, ${mossRgb[1]}, ${mossRgb[2]}, 0.38)`);
    mossGrad.addColorStop(1, `rgba(${mossRgb[0]}, ${mossRgb[1]}, ${mossRgb[2]}, 0.0)`);
    ctx.fillStyle = mossGrad;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}
