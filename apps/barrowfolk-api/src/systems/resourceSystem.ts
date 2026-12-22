import {
  SURVIVAL_MAP_CONSTANTS,
  SURVIVAL_MAP_LAYOUT,
  WEAPON_DEFINITIONS,
  ZOMBIE_DEFENSE_CONSTANTS,
  type ResourceNodeSnapshot,
  type ResourceType,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';

export interface HarvestableNode {
  id: string;
  resourceType: ResourceType;
  label: string;
  x: number;
  z: number;
  remaining: number;
  maxAmount: number;
}

const NODE_RING_RATIOS: readonly number[] = [0.28, 0.36, 0.41];

export function generateResourceNodes(
  arenaSize: number,
  count: number = ZOMBIE_DEFENSE_CONSTANTS.RESOURCE_NODE_COUNT
): ResourceNodeSnapshot[] {
  if (
    arenaSize === SURVIVAL_MAP_CONSTANTS.MAP_SIZE &&
    count === SURVIVAL_MAP_LAYOUT.resourceSpots.length
  ) {
    return SURVIVAL_MAP_LAYOUT.resourceSpots.map((spot) => {
      const maxAmount =
        spot.resourceType === 'wood'
          ? ZOMBIE_DEFENSE_CONSTANTS.WOOD_NODE_MAX_AMOUNT
          : ZOMBIE_DEFENSE_CONSTANTS.STONE_NODE_MAX_AMOUNT;
      return {
        id: spot.id,
        resourceType: spot.resourceType,
        label: spot.label,
        x: spot.x,
        z: spot.z,
        remaining: maxAmount,
        maxAmount,
      };
    });
  }

  const nodes: ResourceNodeSnapshot[] = [];
  const halfBound = Math.max(8, arenaSize / 2 - 4);

  for (let i = 0; i < count; i += 1) {
    const resourceType: ResourceType = i % 2 === 0 ? 'wood' : 'stone';
    const angle = (i / count) * Math.PI * 2 + (resourceType === 'stone' ? 0.14 : 0);
    const radiusRatio = NODE_RING_RATIOS[i % NODE_RING_RATIOS.length];
    const rawRadius = arenaSize * radiusRatio;
    const radius = Math.min(halfBound, Math.max(10, rawRadius));
    const maxAmount =
      resourceType === 'wood'
        ? ZOMBIE_DEFENSE_CONSTANTS.WOOD_NODE_MAX_AMOUNT
        : ZOMBIE_DEFENSE_CONSTANTS.STONE_NODE_MAX_AMOUNT;

    nodes.push({
      id: `res-${i + 1}`,
      resourceType,
      label: resourceType === 'wood' ? 'Timber Tree' : 'Stone Boulder',
      x: Number((Math.cos(angle) * radius).toFixed(2)),
      z: Number((Math.sin(angle) * radius).toFixed(2)),
      remaining: maxAmount,
      maxAmount,
    });
  }

  return nodes;
}

export function findResourceNodeInRange<T extends HarvestableNode>(
  player: { x: number; z: number; isAlive: boolean },
  nodes: Iterable<T>,
  range: number = ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE
): T | null {
  if (!player.isAlive) return null;

  let closest: T | null = null;
  let closestDist = range;

  for (const node of nodes) {
    if (node.remaining <= 0) continue;
    const dist = Math.hypot(node.x - player.x, node.z - player.z);
    if (dist <= closestDist) {
      closest = node;
      closestDist = dist;
    }
  }

  return closest;
}

export function computeHarvestYield(
  weapon: WeaponType,
  resourceType: ResourceType
): number {
  const def = WEAPON_DEFINITIONS[weapon];
  return def?.harvestBonus?.[resourceType] ?? 1;
}

export function harvestResourceNode(
  node: HarvestableNode,
  weapon: WeaponType
): number {
  if (node.remaining <= 0) return 0;
  const yieldAmount = computeHarvestYield(weapon, node.resourceType);
  const harvested = Math.min(node.remaining, Math.max(1, yieldAmount));
  node.remaining -= harvested;
  return harvested;
}

export function replenishResourceNodes(nodes: Iterable<HarvestableNode>): void {
  for (const node of nodes) {
    node.remaining = node.maxAmount;
  }
}
