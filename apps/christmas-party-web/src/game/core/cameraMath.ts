/**
 * Pure camera framing math. Both presets look along -Z (the camera sits on the +Z side), so
 * movement input needs no yaw rotation.
 */
export interface CameraPlan {
  px: number;
  py: number;
  pz: number;
  lx: number;
  ly: number;
  lz: number;
  fov: number;
}

export function createCameraPlan(): CameraPlan {
  return { px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0, fov: 50 };
}

const DEG = Math.PI / 180;

export interface OverviewOptions {
  /** Arena width (x) and depth (z) in metres. */
  width: number;
  depth: number;
  /** Camera pitch above the horizon, degrees. */
  elevationDeg: number;
  /** Safety margin multiplier (1.1 = 10% border). */
  margin: number;
  /** Extra vertical extent for avatars / name tags standing on the arena (m). */
  heightAllowance: number;
}

export const FROSTY_OVERVIEW: OverviewOptions = {
  width: 12,
  depth: 12,
  elevationDeg: 50,
  margin: 1.14,
  heightAllowance: 2,
};

/** Vertical FOV for a viewport: wider for portrait so the arena can still be framed. */
export function overviewFov(aspect: number): number {
  return aspect < 1 ? 58 : 44;
}

/**
 * Distance from the arena centre at which a `width` × `depth` arena fits the view
 * (horizontally AND vertically), for the given vertical FOV and aspect ratio.
 */
export function overviewDistance(aspect: number, fovDeg: number, o: OverviewOptions): number {
  const e = o.elevationDeg * DEG;
  const tanV = Math.tan((fovDeg * DEG) / 2);
  const tanH = tanV * aspect;
  // The near edge of the floor is closer to the camera, so add half the depth projected on view.
  const nearEdge = (o.depth / 2) * Math.cos(e);
  const horizontal = (o.width * o.margin) / (2 * tanH) + nearEdge;
  const verticalSize = o.depth * Math.sin(e) + o.heightAllowance * Math.cos(e);
  const vertical = (verticalSize * o.margin) / (2 * tanV) + nearEdge;
  return Math.max(horizontal, vertical);
}

/** Fixed 3/4 view from the +Z side of the arena centre. */
export function planOverview(aspect: number, out: CameraPlan, o: OverviewOptions = FROSTY_OVERVIEW): CameraPlan {
  const fov = overviewFov(aspect);
  const d = overviewDistance(aspect, fov, o);
  const e = o.elevationDeg * DEG;
  out.px = 0;
  out.py = d * Math.sin(e) - 0.3;
  out.pz = d * Math.cos(e);
  out.lx = 0;
  out.ly = -0.3;
  out.lz = 0;
  out.fov = fov;
  return out;
}

export const FOLLOW_CONFIG = {
  courseWidth: 11.5,
  minDistance: 11,
  maxDistance: 19,
  pitchDeg: 40,
  lookAhead: 5,
  lateralFollow: 0.55,
} as const;

/** Camera behind (+Z) and above the target, looking toward -Z with the course ahead in view. */
export function planFollow(
  x: number,
  y: number,
  z: number,
  aspect: number,
  out: CameraPlan,
): CameraPlan {
  const fov = aspect < 1 ? 62 : 52;
  const tanH = Math.tan((fov * DEG) / 2) * aspect;
  const fit = FOLLOW_CONFIG.courseWidth / (2 * tanH);
  const distance = Math.min(FOLLOW_CONFIG.maxDistance, Math.max(FOLLOW_CONFIG.minDistance, fit));
  const pitch = FOLLOW_CONFIG.pitchDeg * DEG;
  const cx = x * FOLLOW_CONFIG.lateralFollow;
  out.px = cx;
  out.py = y + distance * Math.sin(pitch) + 0.8;
  out.pz = z + distance * Math.cos(pitch);
  out.lx = cx;
  out.ly = y + 0.6;
  out.lz = z - FOLLOW_CONFIG.lookAhead;
  out.fov = fov;
  return out;
}

export const CHASE_CONFIG = {
  distance: 8.2,
  height: 3.9,
  lookAhead: 6,
  lookHeight: 1.0,
  baseFov: 58,
  portraitFov: 66,
  boostFov: 11,
  speedPull: 2.2,
} as const;

/**
 * Chase camera behind a vehicle heading `yaw` (forward = (sin, cos)). `speedFactor` 0..1 pulls the
 * camera back a little at speed, `boost` 0..1 widens the FOV for the speed-up feel.
 */
export function planChase(
  x: number,
  y: number,
  z: number,
  yaw: number,
  speedFactor: number,
  boost: number,
  aspect: number,
  out: CameraPlan,
): CameraPlan {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const back = CHASE_CONFIG.distance + CHASE_CONFIG.speedPull * speedFactor;
  out.px = x - fx * back;
  out.py = y + CHASE_CONFIG.height;
  out.pz = z - fz * back;
  out.lx = x + fx * CHASE_CONFIG.lookAhead;
  out.ly = y + CHASE_CONFIG.lookHeight;
  out.lz = z + fz * CHASE_CONFIG.lookAhead;
  out.fov = (aspect < 1 ? CHASE_CONFIG.portraitFov : CHASE_CONFIG.baseFov) + CHASE_CONFIG.boostFov * boost;
  return out;
}

/** Moves `current` toward `target` along the shortest arc by factor k (0..1). */
export function lerpAngle(current: number, target: number, k: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return current + d * k;
}

export const FEAST_CAMERA_CONFIG = {
  baseDistance: 13.5,
  scaleDistanceFactor: 5.8,
  portraitDistanceBonus: 3.5,
  pitchDeg: 48,
  lookAhead: 1.2,
  baseFov: 48,
  portraitFov: 58,
} as const;

/**
 * Scale-aware overhead 3/4 camera for Feast Square looking along -Z so movement stays
 * camera-aligned. Smoothly pulls back as the followed player grows bigger.
 */
export function planFeast(
  x: number,
  y: number,
  z: number,
  scale: number,
  aspect: number,
  out: CameraPlan,
): CameraPlan {
  const safeScale = Math.max(1, scale);
  const portrait = aspect < 1;
  const dist =
    FEAST_CAMERA_CONFIG.baseDistance +
    (safeScale - 1) * FEAST_CAMERA_CONFIG.scaleDistanceFactor +
    (portrait ? FEAST_CAMERA_CONFIG.portraitDistanceBonus : 0);
  const pitch = FEAST_CAMERA_CONFIG.pitchDeg * DEG;
  const focusY = y + 0.5 * safeScale;
  out.px = x;
  out.py = focusY + dist * Math.sin(pitch);
  out.pz = z + dist * Math.cos(pitch);
  out.lx = x;
  out.ly = focusY;
  out.lz = z - FEAST_CAMERA_CONFIG.lookAhead;
  out.fov = portrait ? FEAST_CAMERA_CONFIG.portraitFov : FEAST_CAMERA_CONFIG.baseFov;
  return out;
}
