import { FEAST_ITEMS } from '../../feast/constants';
import type { FeastItemPlacement, FeastMapDefinition } from './types';

export interface OccupiedCircle {
  x: number;
  z: number;
  radius: number;
}

export interface FeastPoint {
  x: number;
  z: number;
}

const DEFAULT_ATTEMPTS = 60;
const WALL_MARGIN = 1.2;
const OBSTACLE_PAD = 0.9;
const SPAWN_CLEARANCE = 2.4;

function isClearOfObstacles(
  def: FeastMapDefinition,
  x: number,
  z: number,
  radius: number,
): boolean {
  for (const obs of def.obstacles) {
    if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + radius + OBSTACLE_PAD) return false;
  }
  return true;
}

function isClearOfSpawns(
  def: FeastMapDefinition,
  x: number,
  z: number,
  radius: number,
): boolean {
  for (const spawn of def.spawns) {
    if (Math.hypot(x - spawn.x, z - spawn.z) < SPAWN_CLEARANCE + radius) return false;
  }
  return true;
}

function isClearOfOccupied(
  occupied: readonly OccupiedCircle[],
  x: number,
  z: number,
  radius: number,
  gap: number,
): boolean {
  for (const occ of occupied) {
    if (Math.hypot(x - occ.x, z - occ.z) < occ.radius + radius + gap) return false;
  }
  return true;
}

function trySamplePosition(
  def: FeastMapDefinition,
  occupied: readonly OccupiedCircle[],
  radius: number,
  minR: number,
  maxR: number,
  gap: number,
  rng: () => number,
): FeastPoint | null {
  const limit = Math.max(1, def.halfExtent - radius - WALL_MARGIN);
  const minSq = minR * minR;
  const maxSq = Math.max(minSq, maxR * maxR);

  for (let i = 0; i < DEFAULT_ATTEMPTS; i += 1) {
    const r = Math.sqrt(minSq + rng() * (maxSq - minSq));
    const angle = rng() * Math.PI * 2;
    const x = Math.max(-limit, Math.min(limit, Math.cos(angle) * r));
    const z = Math.max(-limit, Math.min(limit, Math.sin(angle) * r));
    if (Math.hypot(x, z) < minR) continue;
    if (!isClearOfObstacles(def, x, z, radius)) continue;
    if (!isClearOfSpawns(def, x, z, radius)) continue;
    if (!isClearOfOccupied(occupied, x, z, radius, gap)) continue;
    return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 };
  }
  return null;
}

/**
 * Picks a random open spot inside the map fence using uniform-area radial sampling,
 * keeping clear of solid obstacles, player spawns, and already occupied circles.
 */
export function pickRandomFeastPosition(
  def: FeastMapDefinition,
  occupied: readonly OccupiedCircle[],
  radius: number,
  minCenterDist: number,
  maxCenterDist: number | undefined,
  rng: () => number,
): FeastPoint | null {
  const limit = Math.max(1, def.halfExtent - radius - WALL_MARGIN);
  const maxR = Math.min(maxCenterDist ?? Math.SQRT2 * limit, Math.SQRT2 * limit);
  const strict = trySamplePosition(def, occupied, radius, minCenterDist, maxR, 0.85, rng);
  if (strict) return strict;
  return trySamplePosition(def, occupied, radius, minCenterDist, maxR, 0.3, rng);
}

/**
 * Scatters edible items organically across a Feast Square map for one round.
 * Places higher-tier landmarks first so smaller treats fill in naturally around the plaza.
 */
export function generateFeastItemPlacements(
  def: FeastMapDefinition,
  rng: () => number,
): FeastItemPlacement[] {
  const placements: FeastItemPlacement[] = [...(def.fixedItems ?? [])];
  const occupied: OccupiedCircle[] = placements.map((p) => ({
    x: p.x,
    z: p.z,
    radius: FEAST_ITEMS[p.kind].radius,
  }));

  const sortedRules = [...def.spawnRules].sort(
    (a, b) => FEAST_ITEMS[b.kind].tier - FEAST_ITEMS[a.kind].tier,
  );

  for (const rule of sortedRules) {
    const spec = FEAST_ITEMS[rule.kind];
    for (let i = 0; i < rule.count; i += 1) {
      const point = pickRandomFeastPosition(
        def,
        occupied,
        spec.radius,
        rule.minCenterDist,
        rule.maxCenterDist,
        rng,
      );
      if (!point) continue;
      occupied.push({ x: point.x, z: point.z, radius: spec.radius });
      placements.push({
        id: `feast_${rule.kind}_${i}`,
        kind: rule.kind,
        x: point.x,
        z: point.z,
        rotY: Math.round(rng() * Math.PI * 200) / 100,
      });
    }
  }
  return placements;
}
