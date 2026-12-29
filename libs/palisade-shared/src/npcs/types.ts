export type NpcRole = 'attacker' | 'boss' | 'defender' | 'dummy';

export type NpcAction = 'idle' | 'move' | 'attack' | 'special_attack' | 'downed';

export type WavePhase =
  | 'idle'
  | 'prep'
  | 'active'
  | 'intermission'
  | 'victory'
  | 'defeat';

export interface NpcAnimationMap {
  readonly idle: string;
  readonly move?: string;
  readonly attack: string;
  readonly special?: string;
  readonly death?: string;
}

export interface NpcSpecialAttackSpec {
  readonly id: string;
  readonly label: string;
  readonly clipName: string;
  readonly shaderEffectId: string;
  readonly cooldownSeconds: number;
  readonly windupSeconds: number;
  readonly durationSeconds: number;
  readonly rangeMeters: number;
  readonly radiusMeters: number;
  readonly damage: number;
  readonly structureDamageMultiplier: number;
  readonly colorPrimary: string;
  readonly colorSecondary: string;
}

/**
 * Data-driven NPC archetype contract. Adding a new enemy, boss, or tower defender
 * requires adding a single entry to `NPC_ARCHETYPE_REGISTRY` and its GLB asset.
 */
export interface NpcArchetypeDefinition {
  readonly id: string;
  readonly name: string;
  readonly role: NpcRole;
  readonly assetKey: string;
  readonly description: string;
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly collisionRadius: number;
  readonly hitRadius: number;
  readonly hitHeight: number;
  readonly aggroRadiusMeters: number;
  readonly leashRadiusMeters: number;
  readonly attackRangeMeters: number;
  readonly attackDamage: number;
  readonly structureDamageMultiplier: number;
  readonly attackCooldownSeconds: number;
  readonly attackReleaseOffsetSeconds: number;
  readonly projectileId?: string;
  readonly specialAttack?: NpcSpecialAttackSpec;
  readonly animations: NpcAnimationMap;
}

export interface WaveSpawnGroup {
  readonly archetypeId: string;
  readonly count: number;
  readonly spawnIntervalSeconds: number;
  readonly spawnZoneIndex?: number;
}

export interface WaveDefinition {
  readonly waveNumber: number;
  readonly title: string;
  readonly prepSeconds: number;
  readonly groups: readonly WaveSpawnGroup[];
  readonly bossAnnouncement?: string;
}
