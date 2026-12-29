import type { StructureSnapshot } from '../building';
import { findEarliestBoxHitInGrid, type SpatialBoxGrid, type WorldBox } from '../collision';
import type { Vec3 } from '../world';
import {
  buildStructureAabbs,
  findEarliestStructureHit,
  intersectSegmentTargetCapsule,
  type WorldAabb,
} from './geometry';
import type {
  ActiveProjectileState,
  CombatantTarget,
  ProjectileDefinition,
  ProjectileEnvironmentImpact,
  ProjectileNumericOverrides,
  ProjectileSnapshot,
  ProjectileStepResult,
  ProjectileTargetImpact,
} from './types';

/**
 * Extensible registry of domain-agnostic projectile definitions.
 * Loadout tables decide which IDs a given weapon/ability can pick; the projectile
 * simulator itself only consumes these physics, damage, and visual fields.
 */
export const PROJECTILE_DEFINITIONS: Readonly<Record<string, ProjectileDefinition>> = {
  wood_arrow: {
    id: 'wood_arrow',
    displayName: 'Wood Arrow',
    physics: {
      speedMetersPerSec: 24,
      gravityMetersPerSec2: 6.5,
      hitRadiusMeters: 0.18,
      maxRangeMeters: 34,
      maxLifetimeSeconds: 2.2,
      pierceCount: 0,
      splashRadiusMeters: 0,
    },
    damage: {
      baseDamage: 26,
      knockbackSpeed: 2.2,
    },
    visual: {
      meshPreset: 'bolt',
      primaryColor: '#8B5A2B',
      emissiveColor: '#D69E2E',
      scale: 1.0,
      spinSpeedRadPerSec: 0,
      trailPreset: 'streak',
      impactPreset: 'sparks',
    },
  },
  heavy_bolt: {
    id: 'heavy_bolt',
    displayName: 'Heavy Bolt',
    physics: {
      speedMetersPerSec: 28,
      gravityMetersPerSec2: 3.5,
      hitRadiusMeters: 0.2,
      maxRangeMeters: 40,
      maxLifetimeSeconds: 2.2,
      pierceCount: 0,
      splashRadiusMeters: 0,
    },
    damage: {
      baseDamage: 34,
      knockbackSpeed: 4.5,
    },
    visual: {
      meshPreset: 'bolt',
      primaryColor: '#CBD5E1',
      emissiveColor: '#EAB308',
      scale: 1.15,
      spinSpeedRadPerSec: 0,
      trailPreset: 'streak',
      impactPreset: 'sparks',
    },
  },
  fire_arrow: {
    id: 'fire_arrow',
    displayName: 'Fire Arrow',
    physics: {
      speedMetersPerSec: 25,
      gravityMetersPerSec2: 5.5,
      hitRadiusMeters: 0.2,
      maxRangeMeters: 34,
      maxLifetimeSeconds: 2.2,
      pierceCount: 0,
      splashRadiusMeters: 1.25,
    },
    damage: {
      baseDamage: 22,
      knockbackSpeed: 2.5,
    },
    visual: {
      meshPreset: 'bolt',
      primaryColor: '#EA580C',
      emissiveColor: '#FDE047',
      scale: 1.08,
      spinSpeedRadPerSec: 0,
      trailPreset: 'ember_sparks',
      impactPreset: 'burst_ring',
    },
  },
  arcane_orb: {
    id: 'arcane_orb',
    displayName: 'Arcane Orb',
    physics: {
      speedMetersPerSec: 18,
      gravityMetersPerSec2: 0,
      hitRadiusMeters: 0.24,
      maxRangeMeters: 26,
      maxLifetimeSeconds: 2.0,
      pierceCount: 0,
      splashRadiusMeters: 0,
    },
    damage: {
      baseDamage: 18,
      knockbackSpeed: 1.8,
    },
    visual: {
      meshPreset: 'orb',
      primaryColor: '#38BDF8',
      emissiveColor: '#7DD3FC',
      scale: 1.0,
      spinSpeedRadPerSec: 6.0,
      trailPreset: 'ember_sparks',
      impactPreset: 'burst_ring',
    },
  },
  ember_orb: {
    id: 'ember_orb',
    displayName: 'Ember Orb',
    physics: {
      speedMetersPerSec: 16,
      gravityMetersPerSec2: 0,
      hitRadiusMeters: 0.28,
      maxRangeMeters: 24,
      maxLifetimeSeconds: 2.0,
      pierceCount: 0,
      splashRadiusMeters: 1.45,
    },
    damage: {
      baseDamage: 24,
      knockbackSpeed: 3.2,
    },
    visual: {
      meshPreset: 'orb',
      primaryColor: '#F97316',
      emissiveColor: '#FDE047',
      scale: 1.15,
      spinSpeedRadPerSec: 8.5,
      trailPreset: 'ember_sparks',
      impactPreset: 'burst_ring',
    },
  },
  frost_shard: {
    id: 'frost_shard',
    displayName: 'Frost Shard',
    physics: {
      speedMetersPerSec: 23,
      gravityMetersPerSec2: 0,
      hitRadiusMeters: 0.2,
      maxRangeMeters: 28,
      maxLifetimeSeconds: 1.8,
      pierceCount: 1,
      splashRadiusMeters: 0,
    },
    damage: {
      baseDamage: 16,
      knockbackSpeed: 1.5,
    },
    visual: {
      meshPreset: 'shard',
      primaryColor: '#67E8F9',
      emissiveColor: '#E0F2FE',
      scale: 1.05,
      spinSpeedRadPerSec: 10.0,
      trailPreset: 'streak',
      impactPreset: 'sparks',
    },
  },
};

export function getProjectileDefinition(id: string): ProjectileDefinition | undefined {
  return PROJECTILE_DEFINITIONS[id];
}

export function normalizeDirection3(dir: Vec3): Vec3 {
  const len = Math.hypot(dir.x, dir.y, dir.z);
  if (len < 1e-6) {
    return { x: 0, y: 0, z: 1 };
  }
  return { x: dir.x / len, y: dir.y / len, z: dir.z / len };
}

export function computeAimDirectionFromYawPitch(aimYaw: number, aimPitch: number): Vec3 {
  const cosPitch = Math.cos(aimPitch);
  return normalizeDirection3({
    x: Math.sin(aimYaw) * cosPitch,
    y: Math.sin(aimPitch),
    z: Math.cos(aimYaw) * cosPitch,
  });
}

export function createProjectileState(params: {
  id: string;
  ownerId: string;
  origin: Vec3;
  direction: Vec3;
  definition: ProjectileDefinition;
  createdAtMs: number;
  overrides?: ProjectileNumericOverrides;
}): ActiveProjectileState {
  const { id, ownerId, origin, direction, definition, createdAtMs, overrides } = params;
  const dir = normalizeDirection3(direction);
  const speed = overrides?.speedMetersPerSec ?? definition.physics.speedMetersPerSec;
  return {
    id,
    definitionId: definition.id,
    ownerId,
    x: origin.x,
    y: origin.y,
    z: origin.z,
    vx: dir.x * speed,
    vy: dir.y * speed,
    vz: dir.z * speed,
    createdAtMs,
    elapsedSeconds: 0,
    distanceTraveled: 0,
    remainingPierces: overrides?.pierceCount ?? definition.physics.pierceCount,
    gravityMetersPerSec2:
      overrides?.gravityMetersPerSec2 ?? definition.physics.gravityMetersPerSec2,
    hitRadiusMeters: definition.physics.hitRadiusMeters,
    maxRangeMeters: overrides?.maxRangeMeters ?? definition.physics.maxRangeMeters,
    maxLifetimeSeconds: definition.physics.maxLifetimeSeconds,
    baseDamage: overrides?.baseDamage ?? definition.damage.baseDamage,
    knockbackSpeed: definition.damage.knockbackSpeed,
    splashRadiusMeters:
      overrides?.splashRadiusMeters ?? definition.physics.splashRadiusMeters,
    hitTargetIds: new Set<string>(),
  };
}

export function toProjectileSnapshot(proj: ActiveProjectileState): ProjectileSnapshot {
  return {
    id: proj.id,
    definitionId: proj.definitionId,
    ownerId: proj.ownerId,
    x: proj.x,
    y: proj.y,
    z: proj.z,
    vx: proj.vx,
    vy: proj.vy,
    vz: proj.vz,
    createdAtMs: proj.createdAtMs,
  };
}

function collectSplashImpacts(
  proj: ActiveProjectileState,
  center: Vec3,
  directTargetId: string | null,
  targets: readonly CombatantTarget[],
  out: ProjectileTargetImpact[]
): void {
  const radius = proj.splashRadiusMeters;
  if (radius <= 0) {
    return;
  }
  for (const target of targets) {
    if (!target.alive || target.id === proj.ownerId || target.id === directTargetId) {
      continue;
    }
    const targetCenterY = target.y + target.height * 0.5 - 0.5;
    const dx = target.x - center.x;
    const dy = targetCenterY - center.y;
    const dz = target.z - center.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > radius + target.radius) {
      continue;
    }
    const falloff = Math.max(0.45, 1 - dist / (radius + target.radius + 0.01));
    const hLen = Math.hypot(dx, dz) || 1;
    out.push({
      projectileId: proj.id,
      definitionId: proj.definitionId,
      ownerId: proj.ownerId,
      targetId: target.id,
      targetKind: target.kind,
      damage: Math.max(1, Math.round(proj.baseDamage * 0.65 * falloff)),
      knockbackVx: (dx / hLen) * proj.knockbackSpeed * 0.6,
      knockbackVz: (dz / hLen) * proj.knockbackSpeed * 0.6,
      isSplash: true,
      hitPosition: { x: target.x, y: Math.max(0.5, center.y), z: target.z },
    });
  }
}

function findEarliestTargetHit(
  proj: ActiveProjectileState,
  start: Vec3,
  end: Vec3,
  targets: readonly CombatantTarget[],
  maxT: number
): { target: CombatantTarget; t: number } | null {
  let best: { target: CombatantTarget; t: number } | null = null;
  for (const target of targets) {
    if (!target.alive || target.id === proj.ownerId || proj.hitTargetIds.has(target.id)) {
      continue;
    }
    const bottomY = target.y - 0.5;
    const topY = bottomY + target.height;
    const hitT = intersectSegmentTargetCapsule(
      start,
      end,
      target.x,
      bottomY,
      topY,
      target.z,
      target.radius + proj.hitRadiusMeters
    );
    if (hitT === null || hitT > maxT) {
      continue;
    }
    if (!best || hitT < best.t) {
      best = { target, t: hitT };
    }
  }
  return best;
}

function lerpPoint(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

const PROJECTILE_GRID_SCRATCH: WorldBox[] = [];

function stepSingleProjectile(
  proj: ActiveProjectileState,
  dtSeconds: number,
  boxes: readonly WorldBox[],
  solidBoxGrid: SpatialBoxGrid | undefined,
  targets: readonly CombatantTarget[],
  targetImpacts: ProjectileTargetImpact[],
  envImpacts: ProjectileEnvironmentImpact[]
): boolean {
  const start: Vec3 = { x: proj.x, y: proj.y, z: proj.z };
  const nextVy = proj.vy - proj.gravityMetersPerSec2 * dtSeconds;
  const end: Vec3 = {
    x: start.x + proj.vx * dtSeconds,
    y: start.y + ((proj.vy + nextVy) * 0.5) * dtSeconds,
    z: start.z + proj.vz * dtSeconds,
  };

  let envT: number | null = solidBoxGrid
    ? findEarliestBoxHitInGrid(start, end, solidBoxGrid, PROJECTILE_GRID_SCRATCH)
    : findEarliestStructureHit(start, end, boxes as readonly WorldAabb[]);
  let envSurface: 'structure' | 'ground' = 'structure';
  if (end.y <= 0.02 && start.y > 0.02) {
    const groundT = (start.y - 0.02) / (start.y - end.y);
    if (envT === null || groundT < envT) {
      envT = Math.max(0, Math.min(1, groundT));
      envSurface = 'ground';
    }
  }

  const maxTargetT = envT ?? 1;
  const targetHit = findEarliestTargetHit(proj, start, end, targets, maxTargetT);

  if (targetHit) {
    const hitPos = lerpPoint(start, end, targetHit.t);
    const speedH = Math.hypot(proj.vx, proj.vz) || 1;
    proj.hitTargetIds.add(targetHit.target.id);
    targetImpacts.push({
      projectileId: proj.id,
      definitionId: proj.definitionId,
      ownerId: proj.ownerId,
      targetId: targetHit.target.id,
      targetKind: targetHit.target.kind,
      damage: proj.baseDamage,
      knockbackVx: (proj.vx / speedH) * proj.knockbackSpeed,
      knockbackVz: (proj.vz / speedH) * proj.knockbackSpeed,
      isSplash: false,
      hitPosition: hitPos,
    });
    collectSplashImpacts(proj, hitPos, targetHit.target.id, targets, targetImpacts);

    if (proj.remainingPierces <= 0) {
      return false;
    }
    proj.remainingPierces -= 1;
  }

  if (envT !== null) {
    const hitPos = lerpPoint(start, end, envT);
    envImpacts.push({
      projectileId: proj.id,
      definitionId: proj.definitionId,
      ownerId: proj.ownerId,
      surface: envSurface,
      hitPosition: hitPos,
    });
    collectSplashImpacts(proj, hitPos, null, targets, targetImpacts);
    return false;
  }

  const stepDist = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
  proj.x = end.x;
  proj.y = end.y;
  proj.z = end.z;
  proj.vy = nextVy;
  proj.elapsedSeconds += dtSeconds;
  proj.distanceTraveled += stepDist;

  return (
    proj.elapsedSeconds <= proj.maxLifetimeSeconds &&
    proj.distanceTraveled <= proj.maxRangeMeters
  );
}

/**
 * Advances all active projectiles using swept segment-vs-capsule & segment-vs-AABB checks.
 * Shared deterministically between authoritative server ticks and local client sandbox.
 */
export function stepProjectileSimulation(
  projectiles: readonly ActiveProjectileState[],
  structures: readonly StructureSnapshot[],
  targets: readonly CombatantTarget[],
  dtSeconds: number,
  environmentBoxes: readonly WorldBox[] = [],
  cachedSolidBoxes?: readonly WorldBox[],
  solidBoxGrid?: SpatialBoxGrid
): ProjectileStepResult {
  const clampedDt = Math.max(0, Math.min(0.1, dtSeconds));
  let boxes: readonly WorldBox[];
  if (solidBoxGrid) {
    boxes = cachedSolidBoxes ?? [];
  } else if (cachedSolidBoxes) {
    boxes = cachedSolidBoxes;
  } else {
    const structureBoxes = structures.length > 0 ? buildStructureAabbs(structures) : [];
    boxes =
      environmentBoxes.length > 0
        ? [...structureBoxes, ...environmentBoxes]
        : structureBoxes;
  }
  const active: ActiveProjectileState[] = [];
  const removedIds: string[] = [];
  const targetImpacts: ProjectileTargetImpact[] = [];
  const environmentImpacts: ProjectileEnvironmentImpact[] = [];

  for (const proj of projectiles) {
    const keepAlive = stepSingleProjectile(
      proj,
      clampedDt,
      boxes,
      solidBoxGrid,
      targets,
      targetImpacts,
      environmentImpacts
    );
    if (keepAlive) {
      active.push(proj);
    } else {
      removedIds.push(proj.id);
    }
  }

  return { active, removedIds, targetImpacts, environmentImpacts };
}
