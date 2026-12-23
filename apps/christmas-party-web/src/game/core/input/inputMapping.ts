/**
 * Pure input helpers (no DOM, no three.js) so they can be unit-tested.
 *
 * World convention: both cameras look along -Z, so "up" on screen = -Z and "right" = +X.
 */

export interface MoveVector {
  moveX: number;
  moveZ: number;
}

export const KEY_BINDINGS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  push: ['ShiftLeft', 'ShiftRight', 'KeyJ', 'KeyE', 'KeyK'],
} as const;

const ALL_GAME_KEYS: ReadonlySet<string> = new Set<string>([
  ...KEY_BINDINGS.up,
  ...KEY_BINDINGS.down,
  ...KEY_BINDINGS.left,
  ...KEY_BINDINGS.right,
  ...KEY_BINDINGS.jump,
  ...KEY_BINDINGS.push,
]);

export function isGameKey(code: string): boolean {
  return ALL_GAME_KEYS.has(code);
}

function anyDown(keys: ReadonlySet<string>, codes: readonly string[]): boolean {
  return codes.some((code) => keys.has(code));
}

/** Normalizes -0 to 0 so payload comparisons and JSON stay clean. */
function clean(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Keyboard state → world-space move vector (unit length on diagonals), rotated by `cameraYaw`
 * (radians; 0 for the current cameras, which look along -Z).
 */
export function mapKeysToMove(keys: ReadonlySet<string>, cameraYaw = 0, normalize = true): MoveVector {
  let x = (anyDown(keys, KEY_BINDINGS.right) ? 1 : 0) - (anyDown(keys, KEY_BINDINGS.left) ? 1 : 0);
  let z = (anyDown(keys, KEY_BINDINGS.down) ? 1 : 0) - (anyDown(keys, KEY_BINDINGS.up) ? 1 : 0);
  const len = Math.hypot(x, z);
  if (len > 0 && normalize) {
    x /= len;
    z /= len;
  }
  if (cameraYaw !== 0 && len > 0) {
    const cos = Math.cos(cameraYaw);
    const sin = Math.sin(cameraYaw);
    const rx = x * cos + z * sin;
    const rz = -x * sin + z * cos;
    x = rx;
    z = rz;
  }
  return { moveX: clean(x), moveZ: clean(z) };
}

/**
 * Virtual joystick thumb offset (pixels from the stick centre, screen y down) → analog move
 * vector clamped to the unit disc. `deadZone` is a fraction of `radius` (0..1): inside it the
 * output is zero and the remaining range is rescaled so the response starts smoothly at 0.
 */
export function joystickVector(dx: number, dy: number, radius: number, deadZone = 0.15): MoveVector {
  if (!(radius > 0)) return { moveX: 0, moveZ: 0 };
  const dist = Math.hypot(dx, dy);
  const raw = dist / radius;
  if (raw <= deadZone || dist === 0) return { moveX: 0, moveZ: 0 };
  const scaled = Math.min(1, (raw - deadZone) / (1 - deadZone));
  return { moveX: clean((dx / dist) * scaled), moveZ: clean((dy / dist) * scaled) };
}

/** Rounds analog values so tiny jitter does not generate network traffic. */
export function quantize(value: number): number {
  return clean(Math.round(value * 100) / 100);
}
