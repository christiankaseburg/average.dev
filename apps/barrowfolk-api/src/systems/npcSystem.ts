import {
  NPC_REGISTRY,
  ZOMBIE_DEFENSE_CONSTANTS,
  distancePointToStructureEdge,
  findFirstBlockingStructureOnSegment,
  getArenaHalfBound,
  getArenaWallInset,
  resolveCircleVsObstacles,
  resolveCircleVsStructures,
  type NpcAction,
  type NpcDefinition,
  type NpcTargetKind,
  type NpcType,
  type ObstacleCircle,
  type PlacedStructureSnapshot,
} from '@average.dev/barrowfolk-shared';
import { applyDamageToTarget, type CombatPlayer } from './combatSystem';

export type NpcTypeConfig = NpcDefinition;

export const NPC_TYPE_CONFIG: Readonly<Record<NpcType, NpcTypeConfig>> =
  NPC_REGISTRY;

export interface WaveConfig {
  day: number;
  zombieCount: number;
  bruteRatio: number;
  healthMultiplier: number;
  damageMultiplier: number;
  speedMultiplier: number;
}

export interface NpcRuntimeEntity {
  id: string;
  npcType: NpcType;
  label: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  health: number;
  maxHealth: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldownMs: number;
  radius: number;
  isAlive: boolean;
  action: NpcAction;
  attackSeq: number;
  targetKind: NpcTargetKind;
  lastAttackAt: number;
  diedAt: number;
}

export interface NpcStepResult {
  expiredIds: string[];
  destroyedStructureIds: string[];
  damagedStructures: Array<{ id: string; health: number }>;
  playerHits: Array<{ targetSessionId: string; targetName: string; eliminated: boolean }>;
}

export function getWaveConfig(day: number, playerCount: number): WaveConfig {
  const safeDay = Math.max(1, Math.floor(day));
  const safePlayers = Math.max(1, Math.floor(playerCount));
  const zombieCount =
    ZOMBIE_DEFENSE_CONSTANTS.BASE_ZOMBIE_COUNT +
    (safeDay - 1) * ZOMBIE_DEFENSE_CONSTANTS.ZOMBIES_PER_WAVE_STEP +
    (safePlayers - 1) * 2;
  const bruteRatio = safeDay <= 1 ? 0 : Math.min(0.35, (safeDay - 1) * 0.1);

  return {
    day: safeDay,
    zombieCount,
    bruteRatio,
    healthMultiplier: 1 + (safeDay - 1) * 0.2,
    damageMultiplier: 1 + (safeDay - 1) * 0.12,
    speedMultiplier: Math.min(1.5, 1 + (safeDay - 1) * 0.05),
  };
}

export function createNpcEntity(
  npcType: NpcType,
  id: string,
  x: number,
  z: number,
  rotationY = 0
): NpcRuntimeEntity {
  const base = NPC_REGISTRY[npcType];
  return {
    id,
    npcType,
    label: base.label,
    x: Number(x.toFixed(2)),
    y: 0,
    z: Number(z.toFixed(2)),
    rotationY,
    health: base.baseHealth,
    maxHealth: base.baseHealth,
    damage: base.baseDamage,
    speed: base.baseSpeed,
    attackRange: base.attackRange,
    attackCooldownMs: base.attackCooldownMs,
    radius: base.radius,
    isAlive: true,
    action: 'idle',
    attackSeq: 0,
    targetKind: 'none',
    lastAttackAt: 0,
    diedAt: 0,
  };
}

export function spawnWaveNpcs(
  day: number,
  arenaSize: number,
  playerCount: number,
  makeId: () => string
): NpcRuntimeEntity[] {
  const config = getWaveConfig(day, playerCount);
  const spawnRadius = Math.max(8, arenaSize / 2 - ZOMBIE_DEFENSE_CONSTANTS.SPAWN_RING_MARGIN);
  const bruteCount =
    config.bruteRatio > 0
      ? Math.max(1, Math.floor(config.zombieCount * config.bruteRatio))
      : 0;
  const spawned: NpcRuntimeEntity[] = [];

  for (let i = 0; i < config.zombieCount; i += 1) {
    const isBrute = bruteCount > 0 && i >= config.zombieCount - bruteCount;
    const npcType: NpcType = isBrute ? 'minotaur_boss' : 'harpy_creep';
    const base = NPC_REGISTRY[npcType];
    const angle = (i / config.zombieCount) * Math.PI * 2 + (day * 0.45);
    const x = Number((Math.cos(angle) * spawnRadius).toFixed(2));
    const z = Number((Math.sin(angle) * spawnRadius).toFixed(2));
    const maxHealth = Math.round(base.baseHealth * config.healthMultiplier);

    spawned.push({
      id: makeId(),
      npcType,
      label: base.label,
      x,
      y: 0,
      z,
      rotationY: Math.atan2(-x, -z),
      health: maxHealth,
      maxHealth,
      damage: Math.max(1, Math.round(base.baseDamage * config.damageMultiplier)),
      speed: base.baseSpeed * config.speedMultiplier,
      attackRange: base.attackRange,
      attackCooldownMs: base.attackCooldownMs,
      radius: base.radius,
      isAlive: true,
      action: 'walking',
      attackSeq: 0,
      targetKind: 'none',
      lastAttackAt: 0,
      diedAt: 0,
    });
  }

  return spawned;
}

function findNearestAlivePlayer(
  npc: NpcRuntimeEntity,
  players: readonly CombatPlayer[]
): CombatPlayer | null {
  let closest: CombatPlayer | null = null;
  let closestDist = Infinity;

  for (const player of players) {
    if (!player.isAlive) continue;
    const dist = Math.hypot(player.x - npc.x, player.z - npc.z);
    if (dist < closestDist) {
      closest = player;
      closestDist = dist;
    }
  }

  return closest;
}

function clampCoord(value: number, halfBound: number): number {
  return Math.max(-halfBound, Math.min(halfBound, value));
}

function findStructureToAttack(
  npc: NpcRuntimeEntity,
  target: CombatPlayer,
  structures: readonly PlacedStructureSnapshot[]
): PlacedStructureSnapshot | null {
  if (structures.length === 0) return null;

  const blocker = findFirstBlockingStructureOnSegment(
    npc.x,
    npc.z,
    target.x,
    target.z,
    structures,
    npc.radius * 0.4
  );
  if (blocker) {
    const edgeDist = distancePointToStructureEdge(npc.x, npc.z, blocker);
    if (edgeDist <= npc.attackRange + 0.35) {
      return blocker;
    }
  }

  // Also check adjacent blocking structures if pushed sideways against a wall/fence.
  const dirX = Math.sin(npc.rotationY);
  const dirZ = Math.cos(npc.rotationY);
  for (const s of structures) {
    const edgeDist = distancePointToStructureEdge(npc.x, npc.z, s);
    if (edgeDist > npc.attackRange + 0.15) continue;
    const toX = s.x - npc.x;
    const toZ = s.z - npc.z;
    const len = Math.hypot(toX, toZ);
    if (len < 0.01 || (toX * dirX + toZ * dirZ) / len > 0.25) {
      return s;
    }
  }

  return null;
}

export interface StepNpcsParams {
  npcs: NpcRuntimeEntity[];
  players: CombatPlayer[];
  structures: PlacedStructureSnapshot[];
  obstacles?: readonly ObstacleCircle[];
  dtSeconds: number;
  now: number;
  arenaSize: number;
}

export function stepNpcs({
  npcs,
  players,
  structures,
  obstacles = [],
  dtSeconds,
  now,
  arenaSize,
}: StepNpcsParams): NpcStepResult {
  const result: NpcStepResult = {
    expiredIds: [],
    destroyedStructureIds: [],
    damagedStructures: [],
    playerHits: [],
  };

  if (dtSeconds <= 0) return result;
  const activeStructures = structures.map((s) => ({ ...s }));
  const destroyedSet = new Set<string>();
  const halfBound = Math.max(
    2,
    getArenaHalfBound(arenaSize, 0.75, getArenaWallInset(arenaSize))
  );

  for (const npc of npcs) {
    if (!npc.isAlive) {
      npc.action = 'dead';
      npc.targetKind = 'none';
      if (npc.diedAt === 0) {
        npc.diedAt = now;
      } else if (now - npc.diedAt >= ZOMBIE_DEFENSE_CONSTANTS.NPC_DEATH_LINGER_MS) {
        result.expiredIds.push(npc.id);
      }
      continue;
    }

    const target = findNearestAlivePlayer(npc, players);
    if (!target) {
      npc.action = 'idle';
      npc.targetKind = 'none';
      continue;
    }

    const dx = target.x - npc.x;
    const dz = target.z - npc.z;
    const distToPlayer = Math.hypot(dx, dz);
    npc.rotationY = Math.atan2(dx, dz);

    const aliveStructures = activeStructures.filter((s) => !destroyedSet.has(s.id));
    const blockingStructure = findStructureToAttack(npc, target, aliveStructures);

    if (blockingStructure) {
      npc.targetKind = 'structure';
      npc.rotationY = Math.atan2(blockingStructure.x - npc.x, blockingStructure.z - npc.z);
      if (now - npc.lastAttackAt >= npc.attackCooldownMs) {
        npc.lastAttackAt = now;
        npc.action = 'attacking';
        npc.attackSeq += 1;
        blockingStructure.health = Math.max(0, blockingStructure.health - npc.damage);
        if (blockingStructure.health <= 0) {
          destroyedSet.add(blockingStructure.id);
          result.destroyedStructureIds.push(blockingStructure.id);
        } else {
          result.damagedStructures.push({
            id: blockingStructure.id,
            health: blockingStructure.health,
          });
        }
      }
      continue;
    }

    if (distToPlayer <= npc.attackRange) {
      npc.targetKind = 'player';
      if (now - npc.lastAttackAt >= npc.attackCooldownMs) {
        npc.lastAttackAt = now;
        npc.action = 'attacking';
        npc.attackSeq += 1;
        const hit = applyDamageToTarget(target, npc.damage);
        result.playerHits.push({
          targetSessionId: hit.targetSessionId,
          targetName: hit.targetName,
          eliminated: hit.eliminated,
        });
      }
      continue;
    }

    npc.targetKind = 'player';
    const inv = distToPlayer > 0.001 ? 1 / distToPlayer : 0;
    const moveStep = npc.speed * dtSeconds;
    npc.x += dx * inv * moveStep;
    npc.z += dz * inv * moveStep;

    const resolved = resolveCircleVsStructures(
      npc.x,
      npc.z,
      npc.radius,
      aliveStructures
    );
    const resolvedObs =
      obstacles.length > 0
        ? resolveCircleVsObstacles(resolved.x, resolved.z, npc.radius, obstacles)
        : resolved;
    npc.x = clampCoord(resolvedObs.x, halfBound);
    npc.z = clampCoord(resolvedObs.z, halfBound);

    if (now - npc.lastAttackAt >= 280) {
      npc.action = 'walking';
    }
  }

  applyNpcSeparation(npcs, halfBound);
  return result;
}

function applyNpcSeparation(npcs: NpcRuntimeEntity[], halfBound: number): void {
  for (let i = 0; i < npcs.length; i += 1) {
    const a = npcs[i];
    if (!a.isAlive) continue;
    for (let j = i + 1; j < npcs.length; j += 1) {
      const b = npcs[j];
      if (!b.isAlive) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const minDist = a.radius + b.radius;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.001 || dist >= minDist) continue;
      const push = (minDist - dist) * 0.25;
      const nx = dx / dist;
      const nz = dz / dist;
      a.x = clampCoord(a.x - nx * push, halfBound);
      a.z = clampCoord(a.z - nz * push, halfBound);
      b.x = clampCoord(b.x + nx * push, halfBound);
      b.z = clampCoord(b.z + nz * push, halfBound);
    }
  }
}
