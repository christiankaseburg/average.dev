import type { NpcAction, NpcRole } from '../npcs/types';
import type { Vec3 } from '../world/types';

export type WeaponId =
  | 'weapon_unarmed'
  | 'weapon_sword_iron'
  | 'weapon_bow_wood'
  | 'weapon_bow_fire'
  | 'weapon_mage_hands';

export type ProjectileMeshPreset = 'bolt' | 'orb' | 'shard';

export type ProjectileTrailPreset = 'none' | 'streak' | 'ember_sparks';

export type ProjectileImpactPreset = 'sparks' | 'burst_ring';

export interface ProjectilePhysicsSpec {
  readonly speedMetersPerSec: number;
  readonly gravityMetersPerSec2: number;
  readonly hitRadiusMeters: number;
  readonly maxRangeMeters: number;
  readonly maxLifetimeSeconds: number;
  readonly pierceCount: number;
  readonly splashRadiusMeters: number;
}

export interface ProjectileDamageSpec {
  readonly baseDamage: number;
  readonly knockbackSpeed: number;
}

export interface ProjectileVisualSpec {
  readonly meshPreset: ProjectileMeshPreset;
  readonly primaryColor: string;
  readonly emissiveColor: string;
  readonly scale: number;
  readonly spinSpeedRadPerSec: number;
  readonly trailPreset: ProjectileTrailPreset;
  readonly impactPreset: ProjectileImpactPreset;
  readonly hasHalo?: boolean;
  readonly impactShaderEffectId?: string;
}

/**
 * Fully domain-agnostic projectile descriptor.
 * The projectile engine operates strictly on these physics/damage/visual fields
 * without knowing which weapon, ability, or character build spawned it.
 */
export interface ProjectileDefinition {
  readonly id: string;
  readonly displayName: string;
  readonly physics: ProjectilePhysicsSpec;
  readonly damage: ProjectileDamageSpec;
  readonly visual: ProjectileVisualSpec;
}

export interface ProjectileNumericOverrides {
  speedMetersPerSec?: number;
  gravityMetersPerSec2?: number;
  baseDamage?: number;
  maxRangeMeters?: number;
  splashRadiusMeters?: number;
  pierceCount?: number;
}

export interface ProjectileSnapshot {
  id: string;
  definitionId: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  createdAtMs: number;
}

export interface ActiveProjectileState extends ProjectileSnapshot {
  elapsedSeconds: number;
  distanceTraveled: number;
  remainingPierces: number;
  gravityMetersPerSec2: number;
  hitRadiusMeters: number;
  maxRangeMeters: number;
  maxLifetimeSeconds: number;
  baseDamage: number;
  knockbackSpeed: number;
  splashRadiusMeters: number;
  hitTargetIds: Set<string>;
}

export type CombatantKind = 'player' | 'npc';

export interface CombatantTarget {
  readonly id: string;
  readonly kind: CombatantKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly height: number;
  readonly alive: boolean;
}

export interface NpcCombatSnapshot {
  id: string;
  name: string;
  kind: 'training_dummy' | 'npc';
  x: number;
  y: number;
  z: number;
  rotationY: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  archetypeId?: string;
  role?: NpcRole;
  action?: NpcAction;
  targetId?: string;
  isBoss?: boolean;
}

export interface ProjectileTargetImpact {
  readonly projectileId: string;
  readonly definitionId: string;
  readonly ownerId: string;
  readonly targetId: string;
  readonly targetKind: CombatantKind;
  readonly damage: number;
  readonly knockbackVx: number;
  readonly knockbackVz: number;
  readonly isSplash: boolean;
  readonly hitPosition: Vec3;
}

export interface ProjectileEnvironmentImpact {
  readonly projectileId: string;
  readonly definitionId: string;
  readonly ownerId: string;
  readonly surface: 'structure' | 'ground';
  readonly hitPosition: Vec3;
}

export interface ProjectileStepResult {
  readonly active: ActiveProjectileState[];
  readonly removedIds: string[];
  readonly targetImpacts: ProjectileTargetImpact[];
  readonly environmentImpacts: ProjectileEnvironmentImpact[];
}

export interface MeleeHitSpec {
  readonly damage: number;
  readonly rangeMeters: number;
  readonly halfArcCos: number;
  readonly knockbackSpeed?: number;
}

export interface MeleeTargetHit {
  readonly targetId: string;
  readonly targetKind: CombatantKind;
  readonly damage: number;
  readonly knockbackVx: number;
  readonly knockbackVz: number;
  readonly hitPosition: Vec3;
}

export interface CombatHitEventPayload {
  attackerId: string;
  targetId: string;
  targetKind: CombatantKind;
  damage: number;
  remainingHp: number;
  maxHp: number;
  eliminated: boolean;
  hitX: number;
  hitY: number;
  hitZ: number;
  projectileDefinitionId?: string;
  weaponStyle?: string;
  weaponId?: WeaponId;
}
