import {
  ALL_EQUIPMENT_SLOTS,
  COMBAT_CONSTANTS,
  EQUIPMENT_SLOT_META,
  WEAPON_DEFINITIONS,
  computeDamageReduction,
  doesSegmentHitStructures,
  type ArenaItemSnapshot,
  type EquipmentLoadout,
  type EquipmentSlot,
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

export interface ProjectileStepResult {
  expired: boolean;
  hit: AttackHitResult | null;
}

const VALID_WEAPONS: ReadonlySet<string> = new Set<WeaponType>([
  'unarmed',
  'sword',
  'bow',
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
    hood: Boolean(eq?.hood),
    shirt: Boolean(eq?.shirt),
    pants: Boolean(eq?.pants),
    shoes: Boolean(eq?.shoes),
    belt: Boolean(eq?.belt),
    shoulderArmor: Boolean(eq?.shoulderArmor),
    armArmor: Boolean(eq?.armArmor),
    armGuard: Boolean(eq?.armGuard),
    kneeGuard: Boolean(eq?.kneeGuard),
    shinCloth: Boolean(eq?.shinCloth),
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
    label: EQUIPMENT_SLOT_META.hood.label,
    slot: 'hood',
    visualType: 'model',
    angleDeg: 0,
    radiusRatio: 0.3,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.shoulderArmor.label,
    slot: 'shoulderArmor',
    visualType: 'model',
    angleDeg: 75,
    radiusRatio: 0.28,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.armArmor.label,
    slot: 'armArmor',
    visualType: 'model',
    angleDeg: 150,
    radiusRatio: 0.3,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.armGuard.label,
    slot: 'armGuard',
    visualType: 'model',
    angleDeg: 210,
    radiusRatio: 0.28,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.kneeGuard.label,
    slot: 'kneeGuard',
    visualType: 'model',
    angleDeg: 300,
    radiusRatio: 0.3,
  },
  {
    kind: 'armor',
    label: EQUIPMENT_SLOT_META.shinCloth.label,
    slot: 'shinCloth',
    visualType: 'model',
    angleDeg: 335,
    radiusRatio: 0.26,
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

export function stepProjectile(
  projectile: ProjectileRuntime,
  dtSeconds: number,
  arenaSize: number,
  targets: CombatPlayer[],
  structures: readonly PlacedStructureSnapshot[] = []
): ProjectileStepResult {
  if (dtSeconds <= 0) {
    return { expired: false, hit: null };
  }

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
  let earliestT = Infinity;
  let earliestHitX = projectile.x;
  let earliestHitZ = projectile.z;

  for (const candidate of targets) {
    if (!candidate.isAlive || candidate.sessionId === projectile.ownerSessionId) {
      continue;
    }
    const t =
      segLenSq > 0
        ? Math.max(
            0,
            Math.min(
              1,
              ((candidate.x - prevX) * moveX + (candidate.z - prevZ) * moveZ) /
                segLenSq
            )
          )
        : 0;
    const closestX = prevX + t * moveX;
    const closestZ = prevZ + t * moveZ;
    const dist = Math.hypot(candidate.x - closestX, candidate.z - closestZ);
    if (dist <= projectile.hitRadius && t < earliestT) {
      earliestT = t;
      earliestTarget = candidate;
      earliestHitX = closestX;
      earliestHitZ = closestZ;
    }
  }

  if (earliestTarget) {
    if (
      structures.length > 0 &&
      doesSegmentHitStructures(prevX, prevZ, earliestHitX, earliestHitZ, projectile.y, structures)
    ) {
      return { expired: true, hit: null };
    }
    return {
      expired: true,
      hit: applyDamageToTarget(earliestTarget, projectile.damage, attacker),
    };
  }

  if (
    structures.length > 0 &&
    doesSegmentHitStructures(prevX, prevZ, projectile.x, projectile.z, projectile.y, structures)
  ) {
    return { expired: true, hit: null };
  }

  const halfBound = arenaSize / 2;
  const outOfBounds =
    Math.abs(projectile.x) > halfBound || Math.abs(projectile.z) > halfBound;
  if (outOfBounds || projectile.distanceTraveled >= projectile.maxRange) {
    return { expired: true, hit: null };
  }

  return { expired: false, hit: null };
}
