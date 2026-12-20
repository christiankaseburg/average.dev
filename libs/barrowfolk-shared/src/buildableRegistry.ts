import type { BuildableDefinition, BuildableFootprint } from './types';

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
    footprint: { width: 2.0, depth: 0.35, height: 1.15 },
    collision: { blocksMovement: true, blocksProjectiles: false },
    snapping: {
      defaultMode: 'chain',
      connectors: [{ localOffset: [-1, 0, 0] }, { localOffset: [1, 0, 0] }],
      chainAnglesDeg: FENCE_CHAIN_ANGLES_DEG,
    },
  },
  {
    id: 'stone_pillar',
    label: 'Stone Pillar',
    category: 'structure',
    description: 'Sturdy carved stone column suited for gates, corners, and landmarks.',
    footprint: { width: 1.0, depth: 1.0, height: 2.2 },
    collision: { blocksMovement: true, blocksProjectiles: true },
    snapping: {
      defaultMode: 'grid',
    },
  },
  {
    id: 'wooden_crate',
    label: 'Wooden Crate',
    category: 'prop',
    description: 'Reinforced supply crate for cover, camps, and staging props.',
    footprint: { width: 1.2, depth: 1.2, height: 1.2 },
    collision: { blocksMovement: true, blocksProjectiles: true },
    snapping: {
      defaultMode: 'grid',
    },
  },
  {
    id: 'oak_barrel',
    label: 'Oak Barrel',
    category: 'prop',
    description: 'Banded oak barrel that places freely or snaps to the ground grid.',
    footprint: { width: 0.9, depth: 0.9, height: 1.1 },
    collision: { blocksMovement: true, blocksProjectiles: true },
    snapping: {
      defaultMode: 'free',
    },
  },
  {
    id: 'timber_bench',
    label: 'Timber Bench',
    category: 'prop',
    description: 'Low wooden camp bench for courtyards and perimeters.',
    footprint: { width: 1.8, depth: 0.7, height: 0.65 },
    collision: { blocksMovement: true, blocksProjectiles: false },
    snapping: {
      defaultMode: 'grid',
    },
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
