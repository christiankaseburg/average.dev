import type { StructureSnapshot } from '../building';
import {
  buildStructureColliders,
  findEarliestBoxHit,
  findEarliestBoxHitInGrid,
  intersectSegmentVerticalCapsule,
  type SpatialBoxGrid,
  type WorldBox,
} from '../collision';
import type { Vec3 } from '../world';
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
      hasHalo: false,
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
      hasHalo: true,
      impactShaderEffectId: 'fire_arrow_burst',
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
      hasHalo: true,
      impactShaderEffectId: 'arcane_orb_burst',
    },
  },
  ballista_bolt: {
    id: 'ballista_bolt',
    displayName: 'Ballista Bolt',
    physics: {
      speedMetersPerSec: 32,
      gravityMetersPerSec2: 3.2,
      hitRadiusMeters: 0.22,
      maxRangeMeters: 36,
      maxLifetimeSeconds: 1.8,
      pierceCount: 1,
      splashRadiusMeters: 0,
    },
    damage: {
      baseDamage: 48,
      knockbackSpeed: 3.8,
    },
    visual: {
      meshPreset: 'bolt',
      primaryColor: '#d97706',
      emissiveColor: '#fde047',
      scale: 1.75,
      spinSpeedRadPerSec: 0,
      trailPreset: 'ember_sparks',
      impactPreset: 'burst_ring',
      hasHalo: true,
      impactShaderEffectId: 'ballista_impact',
    },
  },
  arcane_crystal_bolt: {
    id: 'arcane_crystal_bolt',
    displayName: 'Arcane Crystal Shard',
    physics: {
      speedMetersPerSec: 32,
      gravityMetersPerSec2: 0,
      hitRadiusMeters: 0.42,
      maxRangeMeters: 36,
      maxLifetimeSeconds: 2.2,
      pierceCount: 0,
      splashRadiusMeters: 2.4,
    },
    damage: {
      baseDamage: 62,
      knockbackSpeed: 3.0,
    },
    visual: {
      meshPreset: 'shard',
      primaryColor: '#a855f7',
      emissiveColor: '#38bdf8',
      scale: 1.75,
      spinSpeedRadPerSec: 16.0,
      trailPreset: 'ember_sparks',
      impactPreset: 'burst_ring',
      hasHalo: true,
      impactShaderEffectId: 'arcane_tower_impact',
    },
  },
  crossbow_bolt: {
    id: 'crossbow_bolt',
    displayName: 'Crossbow Bolt',
    physics: {
      speedMetersPerSec: 20,
      gravityMetersPerSec2: 3.8,
      hitRadiusMeters: 0.16,
      maxRangeMeters: 20,
      maxLifetimeSeconds: 1.8,
      pierceCount: 0,
      splashRadiusMeters: 0,
    },
    damage: {
      baseDamage: 12,
      knockbackSpeed: 1.4,
    },
    visual: {
      meshPreset: 'bolt',
      primaryColor: '#5c3a21',
      emissiveColor: '#ef4444',
      scale: 0.95,
      spinSpeedRadPerSec: 0,
      trailPreset: 'streak',
      impactPreset: 'sparks',
      hasHalo: false,
    },
  },
  firebomb_flask: {
    id: 'firebomb_flask',
    displayName: 'Firebomb Flask',
    physics: {
      speedMetersPerSec: 14,
      gravityMetersPerSec2: 9.8,
      hitRadiusMeters: 0.26,
      maxRangeMeters: 18,
      maxLifetimeSeconds: 2.4,
      pierceCount: 0,
      splashRadiusMeters: 2.4,
    },
    damage: {
      baseDamage: 14,
      knockbackSpeed: 1.5,
    },
    visual: {
      meshPreset: 'orb',
      primaryColor: '#ea580c',
      emissiveColor: '#fbbf24',
      scale: 1.15,
      spinSpeedRadPerSec: 8.0,
      trailPreset: 'ember_sparks',
      impactPreset: 'burst_ring',
      hasHalo: true,
      impactShaderEffectId: 'firebomb_pool',
    },
  },
  poison_flask: {
    id: 'poison_flask',
    displayName: 'Poison Flask',
    physics: {
      speedMetersPerSec: 13.5,
      gravityMetersPerSec2: 9.8,
      hitRadiusMeters: 0.26,
      maxRangeMeters: 18,
      maxLifetimeSeconds: 2.4,
      pierceCount: 0,
      splashRadiusMeters: 2.8,
    },
    damage: {
      baseDamage: 8,
      knockbackSpeed: 0.5,
    },
    visual: {
      meshPreset: 'orb',
      primaryColor: '#16a34a',
      emissiveColor: '#4ade80',
      scale: 1.15,
      spinSpeedRadPerSec: 8.0,
      trailPreset: 'ember_sparks',
      impactPreset: 'burst_ring',
      hasHalo: true,
      impactShaderEffectId: 'poison_pool',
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
    const hitT = intersectSegmentVerticalCapsule(start, end, {
      x: target.x,
      bottomY,
      topY,
      z: target.z,
      radius: target.radius + proj.hitRadiusMeters,
    });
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
  envImpacts: ProjectileEnvironmentImpact[],
  groundRadiusMeters?: number
): boolean {
  const start: Vec3 = { x: proj.x, y: proj.y, z: proj.z };
  const nextVy = proj.vy - proj.gravityMetersPerSec2 * dtSeconds;
  const end: Vec3 = {
    x: start.x + proj.vx * dtSeconds,
    y: start.y + ((proj.vy + nextVy) * 0.5) * dtSeconds,
    z: start.z + proj.vz * dtSeconds,
  };

  let envT: number | null = solidBoxGrid
    ? findEarliestBoxHitInGrid(start, end, solidBoxGrid, PROJECTILE_GRID_SCRATCH, proj.ownerId)
    : findEarliestBoxHit(start, end, boxes, proj.ownerId);
  let envSurface: 'structure' | 'ground' = 'structure';
  if (end.y <= 0.02 && start.y > 0.02) {
    const groundT = Math.max(0, Math.min(1, (start.y - 0.02) / (start.y - end.y)));
    const gx = start.x + (end.x - start.x) * groundT;
    const gz = start.z + (end.z - start.z) * groundT;
    const hitsIslandFloor =
      groundRadiusMeters === undefined || Math.hypot(gx, gz) <= groundRadiusMeters;
    if (hitsIslandFloor && (envT === null || groundT < envT)) {
      envT = groundT;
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
  solidBoxGrid?: SpatialBoxGrid,
  groundRadiusMeters?: number
): ProjectileStepResult {
  const clampedDt = Math.max(0, Math.min(0.1, dtSeconds));
  let boxes: readonly WorldBox[];
  if (solidBoxGrid) {
    boxes = cachedSolidBoxes ?? [];
  } else if (cachedSolidBoxes) {
    boxes = cachedSolidBoxes;
  } else {
    const structureBoxes = structures.length > 0 ? buildStructureColliders(structures) : [];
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
      environmentImpacts,
      groundRadiusMeters
    );
    if (keepAlive) {
      active.push(proj);
    } else {
      removedIds.push(proj.id);
    }
  }

  return { active, removedIds, targetImpacts, environmentImpacts };
}
