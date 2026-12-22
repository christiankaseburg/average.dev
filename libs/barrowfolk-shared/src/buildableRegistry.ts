import type {
  BuildableDefinition,
  BuildableFootprint,
  PlayerResources,
} from './types';

export const FENCE_CHAIN_ANGLES_DEG: readonly number[] = [
  0, 45, 90, 135, 180, -45, -90, -135,
];

export const BUILDABLE_DEFINITIONS: readonly BuildableDefinition[] = [
  {
    id: 'wood_fence',
    label: 'Wood Fence',
    category: 'structure',
    description:
      '2m timber fence segment with endpoint sockets that snap cleanly at 45° and 90° angles.',
    modelUrl: '/assets/models/structures/WoodFence.glb',
    footprint: { width: 2.0, depth: 0.35, height: 1.15 },
    collision: { blocksMovement: true, blocksProjectiles: false },
    snapping: {
      defaultMode: 'chain',
      connectors: [{ localOffset: [-1, 0, 0] }, { localOffset: [1, 0, 0] }],
      chainAnglesDeg: FENCE_CHAIN_ANGLES_DEG,
    },
    cost: { wood: 2 },
    maxHealth: 120,
  },
  {
    id: 'limestone_wall',
    label: 'Limestone Wall',
    category: 'structure',
    description:
      '2m sunbaked Greek limestone fortification wall with chain-snap sockets that blocks movement and arrows.',
    modelUrl: '/assets/models/structures/LimestoneWall.glb',
    footprint: { width: 2.0, depth: 0.42, height: 2.0 },
    collision: { blocksMovement: true, blocksProjectiles: true },
    snapping: {
      defaultMode: 'chain',
      connectors: [{ localOffset: [-1, 0, 0] }, { localOffset: [1, 0, 0] }],
      chainAnglesDeg: FENCE_CHAIN_ANGLES_DEG,
    },
    cost: { stone: 3 },
    maxHealth: 320,
  },
  {
    id: 'ballista_tower',
    label: 'Ballista Tower',
    category: 'structure',
    description:
      'Elevated Greek siege defense tower mounted on a 2m grid footprint.',
    modelUrl: '/assets/models/structures/BallistaTower.glb',
    footprint: { width: 2.6, depth: 2.3, height: 3.6 },
    collision: {
      blocksMovement: true,
      blocksProjectiles: true,
      collider: { width: 2.0, depth: 2.0, height: 3.6 },
    },
    snapping: {
      defaultMode: 'grid',
    },
    cost: { wood: 4, stone: 4 },
    maxHealth: 400,
  },
];

export const BUILDABLE_REGISTRY: Readonly<Record<string, BuildableDefinition>> =
  Object.fromEntries(BUILDABLE_DEFINITIONS.map((def) => [def.id, def]));

export function getBuildableDefinition(id: string): BuildableDefinition | undefined {
  return BUILDABLE_REGISTRY[id];
}

export function isValidBuildableId(id: unknown): id is string {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(BUILDABLE_REGISTRY, id);
}

export function getBuildableColliderFootprint(
  definition: BuildableDefinition
): BuildableFootprint {
  return {
    width: definition.collision.collider?.width ?? definition.footprint.width,
    depth: definition.collision.collider?.depth ?? definition.footprint.depth,
    height: definition.collision.collider?.height ?? definition.footprint.height,
  };
}

export function canAffordBuildable(
  definition: BuildableDefinition,
  resources: PlayerResources
): boolean {
  const cost = definition.cost;
  if (!cost) return true;
  if (resources.wood < (cost.wood ?? 0)) return false;
  if (resources.stone < (cost.stone ?? 0)) return false;
  return true;
}

export function computeRefundResources(
  definition: BuildableDefinition,
  ratio: number
): Partial<PlayerResources> {
  const cost = definition.cost;
  if (!cost || ratio <= 0) return {};
  const clamped = Math.min(1, ratio);
  return {
    wood: cost.wood ? Math.floor(cost.wood * clamped) : 0,
    stone: cost.stone ? Math.floor(cost.stone * clamped) : 0,
  };
}
