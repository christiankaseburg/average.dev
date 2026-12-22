import {
  MOVEMENT_CONSTANTS,
  SURVIVAL_MAP_CONSTANTS,
  WEAPON_DEFINITIONS,
  ZOMBIE_DEFENSE_CONSTANTS,
  getNpcDefinition,
  type NpcSnapshot,
  type PlayerSnapshot,
  type ResourceNodeSnapshot,
} from '@average.dev/barrowfolk-shared';

const APPROACH_CLEARANCE_M = 0.35;
const COMBAT_PRIORITY_PADDING_M = 0.5;
const OTS_MIN_AIM_DOT = 0.25;

export interface WorldPoint2D {
  x: number;
  z: number;
}

export interface FindAttackHarvestTargetInput {
  localPlayer: Pick<PlayerSnapshot, 'sessionId' | 'x' | 'z' | 'weapon' | 'isAlive'>;
  resourceNodes: readonly ResourceNodeSnapshot[];
  npcs: readonly NpcSnapshot[];
  players: readonly PlayerSnapshot[];
  allowFriendlyFire: boolean;
  aimYaw: number | null;
  requireAimAlignment: boolean;
}

export function findClickedResourceNode(
  worldX: number,
  worldZ: number,
  nodes: readonly ResourceNodeSnapshot[],
  hitRadius = 1.65
): ResourceNodeSnapshot | null {
  let closest: ResourceNodeSnapshot | null = null;
  let closestDist = hitRadius;

  for (const node of nodes) {
    if (node.remaining <= 0) continue;
    const dist = Math.hypot(node.x - worldX, node.z - worldZ);
    if (dist <= closestDist) {
      closest = node;
      closestDist = dist;
    }
  }

  return closest;
}

export function computeHarvestApproachPoint(
  playerX: number,
  playerZ: number,
  node: ResourceNodeSnapshot
): WorldPoint2D {
  const colliderRadius =
    node.resourceType === 'wood'
      ? SURVIVAL_MAP_CONSTANTS.WOOD_COLLIDER_RADIUS
      : SURVIVAL_MAP_CONSTANTS.STONE_COLLIDER_RADIUS;
  const standoff =
    colliderRadius + MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT + APPROACH_CLEARANCE_M;

  const dx = playerX - node.x;
  const dz = playerZ - node.z;
  const dist = Math.hypot(dx, dz);
  const dirX = dist > 1e-4 ? dx / dist : 0;
  const dirZ = dist > 1e-4 ? dz / dist : 1;

  return {
    x: node.x + dirX * standoff,
    z: node.z + dirZ * standoff,
  };
}

function hasMeleeCombatPriority(
  localPlayer: Pick<PlayerSnapshot, 'sessionId' | 'x' | 'z' | 'weapon'>,
  npcs: readonly NpcSnapshot[],
  players: readonly PlayerSnapshot[],
  allowFriendlyFire: boolean
): boolean {
  const meleeRange = WEAPON_DEFINITIONS[localPlayer.weapon].range;

  for (const npc of npcs) {
    if (!npc.isAlive) continue;
    const dist = Math.hypot(npc.x - localPlayer.x, npc.z - localPlayer.z);
    const npcRadius = getNpcDefinition(npc.npcType).radius;
    if (dist <= meleeRange + npcRadius * 0.5 + COMBAT_PRIORITY_PADDING_M) {
      return true;
    }
  }

  if (!allowFriendlyFire) return false;

  for (const other of players) {
    if (!other.isAlive || other.sessionId === localPlayer.sessionId) continue;
    const dist = Math.hypot(other.x - localPlayer.x, other.z - localPlayer.z);
    if (dist <= meleeRange + COMBAT_PRIORITY_PADDING_M) {
      return true;
    }
  }

  return false;
}

/**
 * Resolves a live resource node to auto-harvest when holding attack in
 * 3/4 ARPG or Over-the-Shoulder modes. Combat targets always take priority.
 */
export function findAttackHarvestTarget({
  localPlayer,
  resourceNodes,
  npcs,
  players,
  allowFriendlyFire,
  aimYaw,
  requireAimAlignment,
}: FindAttackHarvestTargetInput): ResourceNodeSnapshot | null {
  if (!localPlayer.isAlive || localPlayer.weapon === 'bow') return null;
  if (hasMeleeCombatPriority(localPlayer, npcs, players, allowFriendlyFire)) {
    return null;
  }

  const hasAim = typeof aimYaw === 'number' && Number.isFinite(aimYaw);
  const aimDirX = hasAim ? Math.sin(aimYaw) : 0;
  const aimDirZ = hasAim ? Math.cos(aimYaw) : 0;

  let bestNode: ResourceNodeSnapshot | null = null;
  let bestScore = -Infinity;

  for (const node of resourceNodes) {
    if (node.remaining <= 0) continue;
    const dx = node.x - localPlayer.x;
    const dz = node.z - localPlayer.z;
    const dist = Math.hypot(dx, dz);
    if (dist > ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE) continue;

    const dot = hasAim && dist > 1e-4 ? (dx * aimDirX + dz * aimDirZ) / dist : 1;
    if (requireAimAlignment && hasAim && dot < OTS_MIN_AIM_DOT) {
      continue;
    }

    const score = requireAimAlignment && hasAim ? dot * 2 - dist * 0.25 : dot * 0.5 - dist;
    if (score > bestScore) {
      bestScore = score;
      bestNode = node;
    }
  }

  return bestNode;
}
