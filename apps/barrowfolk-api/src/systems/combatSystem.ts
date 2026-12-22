import {
  ALL_EQUIPMENT_SLOTS,
  COMBAT_CONSTANTS,
  EQUIPMENT_SLOT_META,
  WEAPON_DEFINITIONS,
  computeDamageReduction,
  doesSegmentHitObstacles,
  doesSegmentHitStructures,
  getArenaWallInset,
  isPointInsideArenaBox,
  type ArenaItemSnapshot,
  type EquipmentLoadout,
  type EquipmentSlot,
  type NpcAction,
  type ObstacleCircle,
  type PickupVisualType,
  type PlacedStructureSnapshot,
  type PlayerAction,
  type ProjectileKind,
  type WeaponDefinition,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';

export interface CombatPlayer {
  sessionId: string;
  name: string;
  x: number;
  z: number;
  rotationY: number;
  health: number;
  isAlive: boolean;
  kills: number;
  weapon: WeaponType;
  action: PlayerAction;
  equipment: EquipmentLoadout;
}

export interface AttackHitResult {
  targetSessionId: string;
  targetName: string;
  damage: number;
  eliminated: boolean;
}

export interface ProjectileRuntime {
  id: string;
  ownerSessionId: string;
  kind: ProjectileKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  rotationY: number;
  damage: number;
  hitRadius: number;
  maxRange: number;
  distanceTraveled: number;
}

export interface CombatNpc {
  id: string;
  label: string;
  x: number;
  z: number;
  health: number;
  isAlive: boolean;
  action: NpcAction;
  radius: number;
}

export interface NpcHitResult {
  npcId: string;
  label: string;
  damage: number;
  eliminated: boolean;
}

export interface ProjectileStepResult {
  expired: boolean;
  hit: AttackHitResult | null;
  npcHit?: NpcHitResult | null;
}

const VALID_WEAPONS: ReadonlySet<string> = new Set<WeaponType>([
  'unarmed',
  'sword',
  'bow',
  'hatchet',
  'pickaxe',
]);

export function isValidWeaponType(value: unknown): value is WeaponType {
  return typeof value === 'string' && VALID_WEAPONS.has(value);
}

export function isValidEquipmentSlot(value: unknown): value is EquipmentSlot {
  return (
    typeof value === 'string' &&
    ALL_EQUIPMENT_SLOTS.includes(value as EquipmentSlot)
  );
}

export function extractEquipmentLoadout(
  eq: Partial<EquipmentLoadout> | undefined
): EquipmentLoadout {
  return {
    quiver: Boolean(eq?.quiver),
    helm: Boolean(eq?.helm),
    cape: Boolean(eq?.cape),
    bodyArmor: Boolean(eq?.bodyArmor),
    legArmor: Boolean(eq?.legArmor),
    shirt: Boolean(eq?.shirt),
    pants: Boolean(eq?.pants),
    shoes: Boolean(eq?.shoes),
    belt: Boolean(eq?.belt),
  };
}

interface ItemBlueprint {
  kind: 'weapon' | 'armor';
  label: string;
  weapon?: WeaponType;
  slot?: EquipmentSlot;
  visualType: PickupVisualType;
  angleDeg: number;
  radiusRatio: number;
}

const ARENA_ITEM_BLUEPRINTS: readonly ItemBlueprint[] = [
  { kind: 'weapon', label: 'Sword', weapon: 'sword', visualType: 'model', angleDeg: 15, radiusRatio: 0.22 },
  { kind: 'weapon', label: 'Bow', weapon: 'bow', visualType: 'model', angleDeg: 105, radiusRatio: 0.24 },
  { kind: 'weapon', label: 'Sword', weapon: 'sword', visualType: 'model', angleDeg: 195, radiusRatio: 0.22 },
  { kind: 'weapon', label: 'Bow', weapon: 'bow', visualType: 'model', angleDeg: 285, radiusRatio: 0.24 },
  { kind: 'weapon', label: 'Sword', weapon: 'sword', visualType: 'model', angleDeg: 60, radiusRatio: 0.36 },
  { kind: 'weapon', label: 'Bow', weapon: 'bow', visualType: 'model', angleDeg: 240, radiusRatio: 0.36 },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.quiver.label,
    slot: 'quiver',
    visualType: 'model',
    angleDeg: 120,
    radiusRatio: 0.29,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.quiver.label,
    slot: 'quiver',
    visualType: 'model',
    angleDeg: 300,
    radiusRatio: 0.29,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.quiver.label,
    slot: 'quiver',
    visualType: 'model',
    angleDeg: 255,
    radiusRatio: 0.34,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.bodyArmor.label,
    slot: 'bodyArmor',
    visualType: 'model',
    angleDeg: 0,
    radiusRatio: 0.3,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.bodyArmor.label,
    slot: 'bodyArmor',
    visualType: 'model',
    angleDeg: 180,
    radiusRatio: 0.3,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.legArmor.label,
    slot: 'legArmor',
    visualType: 'model',
    angleDeg: 75,
    radiusRatio: 0.28,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.legArmor.label,
    slot: 'legArmor',
    visualType: 'model',
    angleDeg: 215,
    radiusRatio: 0.28,
  },
];

export function generateArenaItems(arenaSize: number): ArenaItemSnapshot[] {
  return ARENA_ITEM_BLUEPRINTS.map((bp, index) => {
    const angleRad = (bp.angleDeg * Math.PI) / 180;
    const radius = arenaSize * bp.radiusRatio;
    return {
      id: `item-${index + 1}`,
      kind: bp.kind,
      label: bp.label,
      weapon: bp.weapon,
      slot: bp.slot,
      visualType: bp.visualType,
      x: Number((Math.cos(angleRad) * radius).toFixed(2)),
      z: Number((Math.sin(angleRad) * radius).toFixed(2)),
    };
  });
}

export function findItemInPickupRange(
  player: { x: number; z: number; isAlive: boolean },
  items: Iterable<ArenaItemSnapshot>,
  radius: number = COMBAT_CONSTANTS.PICKUP_RADIUS
): ArenaItemSnapshot | null {
  if (!player.isAlive) return null;

  let closest: ArenaItemSnapshot | null = null;
  let closestDist = radius;

  for (const item of items) {
    const dist = Math.hypot(item.x - player.x, item.z - player.z);
    if (dist <= closestDist) {
      closest = item;
      closestDist = dist;
    }
  }

  return closest;
}

export function applyDamageToTarget(
  target: CombatPlayer,
  baseDamage: number,
  attacker?: CombatPlayer
): AttackHitResult {
  const mitigation = computeDamageReduction(target.equipment);
  const damage = Math.max(1, Math.round(baseDamage * (1 - mitigation)));
  target.health = Math.max(0, target.health - damage);

  let eliminated = false;
  if (target.health <= 0 && target.isAlive) {
    target.isAlive = false;
    target.action = 'death';
    if (attacker) {
      attacker.kills += 1;
    }
    eliminated = true;
  }

  return {
    targetSessionId: target.sessionId,
    targetName: target.name,
    damage,
    eliminated,
  };
}

export function resolveAttackHit(
  attacker: CombatPlayer,
  targets: CombatPlayer[],
  weapon: WeaponType
): AttackHitResult | null {
  if (!attacker.isAlive) return null;

  const def = WEAPON_DEFINITIONS[weapon];
  const dirX = Math.sin(attacker.rotationY);
  const dirZ = Math.cos(attacker.rotationY);

  let bestTarget: CombatPlayer | null = null;
  let bestDist = def.range;

  for (const candidate of targets) {
    if (!candidate.isAlive || candidate.sessionId === attacker.sessionId) {
      continue;
    }

    const vx = candidate.x - attacker.x;
    const vz = candidate.z - attacker.z;
    const dist = Math.hypot(vx, vz);

    if (dist > bestDist) continue;

    if (def.attackStyle === 'charged_ranged') {
      const forwardDist = vx * dirX + vz * dirZ;
      if (forwardDist <= 0 || forwardDist > def.range) continue;
      const perpDist = Math.abs(vx * dirZ - vz * dirX);
      if (perpDist > 1.4) continue;
      if (forwardDist <= bestDist) {
        bestDist = forwardDist;
        bestTarget = candidate;
      }
    } else {
      const isPointBlank = dist < 0.8;
      const dot = dist > 0 ? (vx * dirX + vz * dirZ) / dist : 1;
      if (!isPointBlank && dot < 0.35) continue;
      bestDist = dist;
      bestTarget = candidate;
    }
  }

  if (!bestTarget) return null;
  return applyDamageToTarget(bestTarget, def.damage, attacker);
}

export function applyDamageToNpc(
  npc: CombatNpc,
  baseDamage: number,
  attacker?: Pick<CombatPlayer, 'kills'>
): NpcHitResult {
  const damage = Math.max(1, Math.round(baseDamage));
  npc.health = Math.max(0, npc.health - damage);

  let eliminated = false;
  if (npc.health <= 0 && npc.isAlive) {
    npc.isAlive = false;
    npc.action = 'dead';
    if (attacker) {
      attacker.kills += 1;
    }
    eliminated = true;
  } else if (npc.isAlive) {
    npc.action = 'hurt';
  }

  return {
    npcId: npc.id,
    label: npc.label,
    damage,
    eliminated,
  };
}

export function resolveMeleeHitAgainstNpcs(
  attacker: Pick<CombatPlayer, 'x' | 'z' | 'rotationY' | 'isAlive' | 'kills'>,
  npcs: CombatNpc[],
  weapon: WeaponType
): NpcHitResult | null {
  if (!attacker.isAlive) return null;

  const def = WEAPON_DEFINITIONS[weapon];
  if (def.attackStyle === 'charged_ranged') return null;

  const dirX = Math.sin(attacker.rotationY);
  const dirZ = Math.cos(attacker.rotationY);

  let bestNpc: CombatNpc | null = null;
  let bestDist = def.range;

  for (const candidate of npcs) {
    if (!candidate.isAlive) continue;
    const vx = candidate.x - attacker.x;
    const vz = candidate.z - attacker.z;
    const dist = Math.hypot(vx, vz);
    const effectiveRange = def.range + candidate.radius * 0.5;
    if (dist > effectiveRange) continue;

    const isPointBlank = dist < 0.85;
    const dot = dist > 0 ? (vx * dirX + vz * dirZ) / dist : 1;
    if (!isPointBlank && dot < 0.3) continue;

    if (dist <= bestDist + candidate.radius * 0.5) {
      bestDist = dist;
      bestNpc = candidate;
    }
  }

  if (!bestNpc) return null;
  return applyDamageToNpc(bestNpc, def.damage, attacker);
}

export function createProjectile(
  id: string,
  attacker: Pick<CombatPlayer, 'sessionId' | 'x' | 'z' | 'rotationY'>,
  weaponDef: WeaponDefinition,
  chargeRatio = 1
): ProjectileRuntime | null {
  const cfg = weaponDef.projectile;
  if (!cfg) return null;

  const ratio = Math.max(0, Math.min(1, chargeRatio));
  const speed =
    cfg.minSpeed !== undefined && cfg.maxSpeed !== undefined
      ? cfg.minSpeed + (cfg.maxSpeed - cfg.minSpeed) * ratio
      : cfg.speed;

  const dirX = Math.sin(attacker.rotationY);
  const dirZ = Math.cos(attacker.rotationY);

  return {
    id,
    ownerSessionId: attacker.sessionId,
    kind: cfg.kind,
    x: attacker.x + dirX * 0.85,
    y: cfg.spawnHeight,
    z: attacker.z + dirZ * 0.85,
    vx: dirX * speed,
    vz: dirZ * speed,
    rotationY: attacker.rotationY,
    damage: weaponDef.damage,
    hitRadius: cfg.hitRadius,
    maxRange: cfg.maxRange,
    distanceTraveled: 0,
  };
}

export interface StepProjectileOptions {
  allowPlayerHits?: boolean;
  npcs?: CombatNpc[];
  obstacles?: readonly ObstacleCircle[];
}

export function stepProjectile(
  projectile: ProjectileRuntime,
  dtSeconds: number,
  arenaSize: number,
  targets: CombatPlayer[],
  structures: readonly PlacedStructureSnapshot[] = [],
  options: StepProjectileOptions = {}
): ProjectileStepResult {
  if (dtSeconds <= 0) {
    return { expired: false, hit: null, npcHit: null };
  }

  const allowPlayerHits = options.allowPlayerHits ?? true;
  const npcs = options.npcs ?? [];
  const obstacles = options.obstacles ?? [];

  const prevX = projectile.x;
  const prevZ = projectile.z;
  const moveX = projectile.vx * dtSeconds;
  const moveZ = projectile.vz * dtSeconds;
  projectile.x += moveX;
  projectile.z += moveZ;
  const segLenSq = moveX * moveX + moveZ * moveZ;
  projectile.distanceTraveled += Math.sqrt(segLenSq);

  const attacker = targets.find((t) => t.sessionId === projectile.ownerSessionId);

  // Find earliest swept segment-to-circle hit to prevent tunneling and resolve pillar occlusion.
  let earliestTarget: CombatPlayer | null = null;
  let earliestNpc: CombatNpc | null = null;
  let earliestT = Infinity;
  let earliestHitX = projectile.x;
  let earliestHitZ = projectile.z;

  const projectOntoSegment = (cx: number, cz: number): { t: number; x: number; z: number; dist: number } => {
    const t =
      segLenSq > 0
        ? Math.max(
            0,
            Math.min(
              1,
              ((cx - prevX) * moveX + (cz - prevZ) * moveZ) / segLenSq
            )
          )
        : 0;
    const x = prevX + t * moveX;
    const z = prevZ + t * moveZ;
    return { t, x, z, dist: Math.hypot(cx - x, cz - z) };
  };

  if (allowPlayerHits) {
    for (const candidate of targets) {
      if (!candidate.isAlive || candidate.sessionId === projectile.ownerSessionId) {
        continue;
      }
      const proj = projectOntoSegment(candidate.x, candidate.z);
      if (proj.dist <= projectile.hitRadius && proj.t < earliestT) {
        earliestT = proj.t;
        earliestTarget = candidate;
        earliestNpc = null;
        earliestHitX = proj.x;
        earliestHitZ = proj.z;
      }
    }
  }

  for (const npc of npcs) {
    if (!npc.isAlive) continue;
    const proj = projectOntoSegment(npc.x, npc.z);
    const hitRadius = Math.max(projectile.hitRadius, npc.radius + 0.35);
    if (proj.dist <= hitRadius && proj.t < earliestT) {
      earliestT = proj.t;
      earliestNpc = npc;
      earliestTarget = null;
      earliestHitX = proj.x;
      earliestHitZ = proj.z;
    }
  }

  if (earliestTarget || earliestNpc) {
    if (
      structures.length > 0 &&
      doesSegmentHitStructures(prevX, prevZ, earliestHitX, earliestHitZ, projectile.y, structures)
    ) {
      return { expired: true, hit: null, npcHit: null };
    }
    if (
      obstacles.length > 0 &&
      doesSegmentHitObstacles(prevX, prevZ, earliestHitX, earliestHitZ, projectile.y, obstacles)
    ) {
      return { expired: true, hit: null, npcHit: null };
    }
    if (earliestNpc) {
      return {
        expired: true,
        hit: null,
        npcHit: applyDamageToNpc(earliestNpc, projectile.damage, attacker),
      };
    }
    if (earliestTarget) {
      return {
        expired: true,
        hit: applyDamageToTarget(earliestTarget, projectile.damage, attacker),
        npcHit: null,
      };
    }
  }

  if (
    structures.length > 0 &&
    doesSegmentHitStructures(prevX, prevZ, projectile.x, projectile.z, projectile.y, structures)
  ) {
    return { expired: true, hit: null, npcHit: null };
  }

  if (
    obstacles.length > 0 &&
    doesSegmentHitObstacles(prevX, prevZ, projectile.x, projectile.z, projectile.y, obstacles)
  ) {
    return { expired: true, hit: null, npcHit: null };
  }

  const outOfBounds = !isPointInsideArenaBox(
    projectile.x,
    projectile.y,
    projectile.z,
    arenaSize,
    getArenaWallInset(arenaSize)
  );
  if (outOfBounds || projectile.distanceTraveled >= projectile.maxRange) {
    return { expired: true, hit: null, npcHit: null };
  }

  return { expired: false, hit: null, npcHit: null };
}
