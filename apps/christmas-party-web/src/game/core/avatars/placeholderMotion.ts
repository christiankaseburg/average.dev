import type { PlayerAnimState } from '@average.dev/christmas-party-shared';

/**
 * Procedural animation for the placeholder figures (no skeleton needed). Pure: writes into a
 * reusable `out` so there are no per-frame allocations.
 *
 * Hierarchy it drives (feet pivot): outer group → `spinY` + `liftY` (+ `bobY`), inner group →
 * `tiltX` and the squash/stretch scale.
 */
export interface PlaceholderMotion {
  bobY: number;
  liftY: number;
  spinY: number;
  tiltX: number;
  tiltZ: number;
  scaleY: number;
  scaleXZ: number;
}

export function createMotion(): PlaceholderMotion {
  return { bobY: 0, liftY: 0, spinY: 0, tiltX: 0, tiltZ: 0, scaleY: 1, scaleXZ: 1 };
}

const LYING = -Math.PI / 2;
const LYING_LIFT = 0.32;
const KNOCK_FALL_SECONDS = 0.3;
const KNOCK_SPIN_SECONDS = 0.5;
const GETUP_SECONDS = 0.5;
const PUSH_SECONDS = 0.3;

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function reset(out: PlaceholderMotion): void {
  out.bobY = 0;
  out.liftY = 0;
  out.spinY = 0;
  out.tiltX = 0;
  out.tiltZ = 0;
  out.scaleY = 1;
  out.scaleXZ = 1;
}

/**
 * @param time   global time in seconds (drives cycles)
 * @param animTime seconds since the anim state last changed (drives one-shots)
 */
export function placeholderMotion(
  out: PlaceholderMotion,
  anim: PlayerAnimState | '',
  time: number,
  animTime: number,
): void {
  reset(out);
  switch (anim) {
    case 'run':
      out.bobY = Math.abs(Math.sin(time * 12)) * 0.1;
      out.tiltX = 0.14;
      out.tiltZ = Math.sin(time * 12) * 0.08;
      out.scaleY = 1 + Math.sin(time * 24) * 0.03;
      break;
    case 'jump':
      out.scaleY = 1.18;
      out.scaleXZ = 0.9;
      break;
    case 'fall':
      out.scaleY = 1.08;
      out.scaleXZ = 0.96;
      out.tiltZ = Math.sin(time * 20) * 0.1;
      break;
    case 'push': {
      const k = Math.sin(clamp01(animTime / PUSH_SECONDS) * Math.PI);
      out.tiltX = 0.55 * k;
      out.scaleY = 1 - 0.08 * k;
      out.scaleXZ = 1 + 0.05 * k;
      break;
    }
    case 'knocked': {
      const fall = easeOut(clamp01(animTime / KNOCK_FALL_SECONDS));
      out.tiltX = LYING * fall;
      out.liftY = LYING_LIFT * fall;
      out.spinY = easeOut(clamp01(animTime / KNOCK_SPIN_SECONDS)) * Math.PI * 4;
      break;
    }
    case 'getup': {
      const rise = easeOut(clamp01(animTime / GETUP_SECONDS));
      out.tiltX = LYING * (1 - rise);
      out.liftY = LYING_LIFT * (1 - rise);
      out.scaleY = 1 - 0.1 * Math.sin(rise * Math.PI);
      break;
    }
    case 'celebrate':
      out.bobY = Math.abs(Math.sin(time * 8)) * 0.28;
      out.spinY = Math.sin(time * 4) * 0.5;
      out.scaleY = 1 + Math.sin(time * 16) * 0.04;
      break;
    case 'sad':
    case 'eliminated':
      out.tiltX = 0.38;
      out.scaleY = 0.92;
      break;
    default:
      out.bobY = Math.sin(time * 2) * 0.02;
      out.scaleY = 1 + Math.sin(time * 2) * 0.015;
      break;
  }
}
