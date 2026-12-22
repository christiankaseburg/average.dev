import {
  createBox,
  createCylinder,
  type BoxCollider,
  type Collider,
  type HazardShape,
} from '../physics/colliders';

export interface SweeperConfig {
  id: string;
  x: number;
  z: number;
  armLength: number;
  /** Radians per second (sign = direction). */
  omega: number;
  phase: number;
  ballRadius: number;
  ballY: number;
}

/** Visual/physical sizes of the sweeper's arm and centre post (must match the Blender model). */
export const SWEEPER_PARTS = {
  armRadius: 0.09,
  postRadius: 0.25,
  postHeight: 1.5,
} as const;

export interface SlidingPresentConfig {
  id: string;
  z: number;
  baseX: number;
  amplitude: number;
  /** Radians per second of the sine motion. */
  speed: number;
  phase: number;
  halfWidth: number;
  halfDepth: number;
  height: number;
}

export interface BumperConfig {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface CheckpointConfig {
  /** Reached once a player's z is at or beyond this (more negative). */
  z: number;
  /** Respawn point (feet). */
  spawnX: number;
  spawnZ: number;
}

export const CANDY_CANE_DASH = {
  courseWidth: 10,
  startZ: 4,
  endZ: -114,
  finishZ: -104,
  killY: -5,
  respawnDelaySeconds: 1.5,
  /** Seconds remaining after the first finisher before the round ends. */
  finishGraceSeconds: 30,
  matchCapSeconds: 180,
  wallHeight: 1.6,
} as const;

export const CANDY_SWEEPERS: readonly SweeperConfig[] = [
  { id: 'sweeper_1', x: 0, z: -20, armLength: 4.2, omega: 1.4, phase: 0, ballRadius: 0.55, ballY: 0.6 },
  { id: 'sweeper_2', x: 0, z: -30, armLength: 4.2, omega: -1.8, phase: 1.2, ballRadius: 0.55, ballY: 0.6 },
  { id: 'sweeper_3', x: 0, z: -74, armLength: 4.2, omega: 1.6, phase: 0.4, ballRadius: 0.55, ballY: 0.6 },
  { id: 'sweeper_4', x: 0, z: -86, armLength: 4.2, omega: -2.0, phase: 0.8, ballRadius: 0.55, ballY: 0.6 },
];

export const CANDY_PRESENTS: readonly SlidingPresentConfig[] = [
  { id: 'present_1', z: -46, baseX: 0, amplitude: 2.8, speed: 1.4, phase: 0, halfWidth: 1.3, halfDepth: 0.6, height: 1.0 },
  { id: 'present_2', z: -52, baseX: 0, amplitude: 2.8, speed: 1.8, phase: 2, halfWidth: 1.3, halfDepth: 0.6, height: 1.0 },
  { id: 'present_3', z: -58, baseX: 0, amplitude: 2.8, speed: 1.2, phase: 4, halfWidth: 1.3, halfDepth: 0.6, height: 1.0 },
];

export const CANDY_BUMPERS: readonly BumperConfig[] = [
  { id: 'bumper_1', x: -2.5, z: -70.5, radius: 0.9, height: 1.8 },
  { id: 'bumper_2', x: 2.8, z: -78, radius: 0.9, height: 1.8 },
  { id: 'bumper_3', x: -3, z: -81, radius: 0.9, height: 1.8 },
  { id: 'bumper_4', x: 2.5, z: -90.5, radius: 0.9, height: 1.8 },
];

export const CANDY_CHECKPOINTS: readonly CheckpointConfig[] = [
  { z: 4, spawnX: 0, spawnZ: -1 },
  { z: -40, spawnX: 0, spawnZ: -42 },
  { z: -68, spawnX: 0, spawnZ: -70 },
];

/** [farZ, nearZ] extents (z decreasing along the course) for ground slabs separated by gaps. */
const GROUND_SEGMENTS: readonly [number, number][] = [
  [-36, 4],
  [-64, -39],
  [-114, -66.5],
];

/** z-ranges that have side walls. */
const WALL_RANGES: readonly [number, number][] = [
  [-36, 4],
  [-114, -92],
];

export function createCandyColliders(): Collider[] {
  const out: Collider[] = [];
  const width = CANDY_CANE_DASH.courseWidth;
  GROUND_SEGMENTS.forEach(([far, near], index) => {
    out.push(
      createBox(`ground_${index}`, 0, -0.5, (far + near) / 2, width, 1, near - far)
    );
  });
  WALL_RANGES.forEach(([far, near], index) => {
    const centerZ = (far + near) / 2;
    const length = near - far;
    const wallY = CANDY_CANE_DASH.wallHeight / 2;
    out.push(createBox(`wall_${index}_l`, -(width / 2 + 0.25), wallY, centerZ, 0.5, CANDY_CANE_DASH.wallHeight, length));
    out.push(createBox(`wall_${index}_r`, width / 2 + 0.25, wallY, centerZ, 0.5, CANDY_CANE_DASH.wallHeight, length));
  });
  out.push(createBox('end_wall', 0, 1, CANDY_CANE_DASH.endZ - 0.25, width + 1, 2, 0.5));
  out.push(createBox('start_wall', 0, 1, CANDY_CANE_DASH.startZ + 0.25, width + 1, 2, 0.5));
  for (const b of CANDY_BUMPERS) {
    out.push(createCylinder(b.id, b.x, b.z, b.radius, 0, b.height));
  }
  return out;
}

export function candyStartSpawns(): { x: number; y: number; z: number; faceY: number }[] {
  return [-3, -1, 1, 3].map((x) => ({ x, y: 0, z: -1, faceY: Math.PI }));
}

export function sweeperAngle(cfg: SweeperConfig, t: number): number {
  return cfg.phase + cfg.omega * t;
}

/** Two balls on opposite ends of the arm. */
export function sweeperBalls(cfg: SweeperConfig, t: number): HazardShape[] {
  const angle = sweeperAngle(cfg, t);
  return [0, 1].map((i) => {
    const a = angle + i * Math.PI;
    return {
      kind: 'sphere' as const,
      id: `${cfg.id}_ball_${i}`,
      x: cfg.x + Math.sin(a) * cfg.armLength,
      y: cfg.ballY,
      z: cfg.z + Math.cos(a) * cfg.armLength,
      radius: cfg.ballRadius,
    };
  });
}

/**
 * Everything on a sweeper that hurts: the two ornament balls, the arm between them and the centre
 * post. Players can still jump over the arm (it is low) but can no longer walk through it.
 */
export function sweeperHazards(cfg: SweeperConfig, t: number): HazardShape[] {
  const [a, b] = sweeperBalls(cfg, t);
  const hazards: HazardShape[] = [a, b];
  if (a.kind === 'sphere' && b.kind === 'sphere') {
    hazards.push({
      kind: 'segment',
      id: `${cfg.id}_arm`,
      x1: a.x,
      z1: a.z,
      x2: b.x,
      z2: b.z,
      y: cfg.ballY,
      radius: SWEEPER_PARTS.armRadius,
    });
  }
  hazards.push({
    kind: 'cylinder',
    id: `${cfg.id}_post`,
    x: cfg.x,
    z: cfg.z,
    radius: SWEEPER_PARTS.postRadius,
    minY: 0,
    maxY: SWEEPER_PARTS.postHeight,
  });
  return hazards;
}

export function presentX(cfg: SlidingPresentConfig, t: number): number {
  return cfg.baseX + Math.sin(cfg.phase + cfg.speed * t) * cfg.amplitude;
}

export function presentHazard(cfg: SlidingPresentConfig, t: number): HazardShape {
  const x = presentX(cfg, t);
  return {
    kind: 'box',
    id: cfg.id,
    minX: x - cfg.halfWidth,
    maxX: x + cfg.halfWidth,
    minY: 0,
    maxY: cfg.height,
    minZ: cfg.z - cfg.halfDepth,
    maxZ: cfg.z + cfg.halfDepth,
  };
}

export function allCandyHazards(t: number): HazardShape[] {
  const hazards: HazardShape[] = [];
  for (const s of CANDY_SWEEPERS) hazards.push(...sweeperHazards(s, t));
  for (const p of CANDY_PRESENTS) hazards.push(presentHazard(p, t));
  return hazards;
}

/** Highest checkpoint index a player has reached based on how far down the course they are. */
export function checkpointIndexFor(z: number): number {
  let index = 0;
  CANDY_CHECKPOINTS.forEach((cp, i) => {
    if (z <= cp.z) index = i;
  });
  return index;
}

export type { BoxCollider };
