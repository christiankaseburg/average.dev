import { FROSTY_TILES } from '@average.dev/christmas-party-shared';

/** Visual offsets of one tile for a given server state. Pure; writes into a reusable object. */
export interface TileVisual {
  dx: number;
  dy: number;
  dz: number;
  rotX: number;
  rotZ: number;
  scale: number;
  /** 0..1 glow/tint amount (shaking warning flash, falling fade-out). */
  tint: number;
}

export function createTileVisual(): TileVisual {
  return { dx: 0, dy: 0, dz: 0, rotX: 0, rotZ: 0, scale: 1, tint: 0 };
}

/** The collider (and therefore the prediction) is solid only until the tile starts falling. */
export function isTileSolid(state: string): boolean {
  return state !== 'falling' && state !== 'gone';
}

const FALL_GRAVITY = 14;

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * @param state  server tile state (`idle | shaking | falling | gone`)
 * @param timer  seconds spent in that state
 * @param time   global clock (drives the jitter)
 * @param seed   per-tile constant so tiles do not shake in sync
 */
export function tileVisual(out: TileVisual, state: string, timer: number, time: number, seed: number): void {
  out.dx = 0;
  out.dy = 0;
  out.dz = 0;
  out.rotX = 0;
  out.rotZ = 0;
  out.scale = 1;
  out.tint = 0;

  switch (state) {
    case 'shaking': {
      const k = clamp01(timer / FROSTY_TILES.shakeSeconds);
      // Readable rattle: ~4 cm building to ~13 cm, with a tilting wobble and a little hop.
      const amp = 0.04 + 0.09 * k;
      out.dx = Math.sin(time * 61 + seed) * amp;
      out.dz = Math.cos(time * 53 + seed * 1.7) * amp;
      out.dy = Math.abs(Math.sin(time * 47 + seed * 0.6)) * amp * 0.9;
      out.rotX = Math.sin(time * 43 + seed * 2.1) * (0.025 + 0.07 * k);
      out.rotZ = Math.cos(time * 39 + seed * 0.8) * (0.025 + 0.07 * k);
      // Warning flash that speeds up as the tile is about to fall.
      out.tint = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(timer * (10 + 16 * k))) * (0.4 + 0.6 * k);
      break;
    }
    case 'falling': {
      const t = Math.max(0, timer);
      out.dy = -0.5 * FALL_GRAVITY * t * t;
      out.rotX = t * (0.8 + 0.4 * Math.sin(seed));
      out.rotZ = t * (0.6 + 0.4 * Math.cos(seed));
      out.scale = 1 - smoothstep(0.55, FROSTY_TILES.fallSeconds, t);
      out.tint = 0.35;
      break;
    }
    case 'gone':
      out.scale = 0;
      break;
    default:
      break;
  }
}

export const TILE_COLORS = ['#e04a52', '#2fa866'] as const;

/** Checkerboard of red / green wrapping paper. */
export function tileBaseColor(row: number, col: number): string {
  return TILE_COLORS[(row + col) % 2];
}
