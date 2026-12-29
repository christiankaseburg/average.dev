import type { StructureDefinition } from './types';

/**
 * Default multiplayer structures grounded on the canonical 1m × 1m world grid.
 * Placeholder primitives can be swapped for GLB models via the optional `modelUrl` field.
 */
export const CORE_STRUCTURES: readonly StructureDefinition[] = [
  {
    id: 'wall',
    name: 'Wall',
    category: 'defense',
    description: '1m defensive wall segment. Click or drag to build straight or L-shaped runs.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 1.0, height: 1.5, depth: 0.4 },
    placementMode: 'line',
    primitive: {
      kind: 'wall_box',
      primaryColor: '#8d5b34',
      accentColor: '#6e4526',
    },
    wallConnection: {
      enabled: true,
      actsAsWall: true,
      sides: 'all',
      mode: 'auto',
      edgeInsetMeters: 0,
    },
    maxHp: 180,
    pathCostWeight: 22,
  },
  {
    id: 'wood_wall',
    name: 'Wood Wall',
    category: 'defense',
    description:
      '1m wooden palisade wall segment. Click or drag L-runs, or Shift+drag a rectangular wall box.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 1.0, height: 1.9, depth: 0.34 },
    placementMode: 'line',
    primitive: {
      kind: 'wall_box',
      primaryColor: '#6f4a2a',
      accentColor: '#4f331c',
    },
    wallConnection: {
      enabled: true,
      actsAsWall: true,
      sides: 'all',
      mode: 'auto',
      edgeInsetMeters: 0,
    },
    assetKey: 'wood_wall_straight',
    wallAssetKeys: {
      straight: 'wood_wall_straight',
      arm: 'wood_wall_arm',
      post: 'wood_wall_post',
    },
    maxHp: 180,
    pathCostWeight: 22,
  },
  {
    id: 'wood_gate',
    name: 'Wood Gate',
    category: 'defense',
    description:
      '2×1 wooden palisade gate matching Wood Wall. Press [E] nearby to open or close.',
    gridFootprint: { widthCells: 2, depthCells: 1 },
    dimensions: { width: 2.0, height: 2.5, depth: 0.48 },
    placementMode: 'single',
    primitive: {
      kind: 'gate_frame',
      primaryColor: '#6f4a2a',
      accentColor: '#4f331c',
    },
    wallConnection: {
      enabled: true,
      sides: 'x_ends',
      mode: 'auto',
      edgeInsetMeters: 0,
    },
    assetKey: 'wood_gate',
    maxHp: 220,
    pathCostWeight: 8,
    interaction: {
      interactionId: 'wooden_gate_toggle',
      defaultState: 'closed',
      blocksMovementWhenOpen: false,
      blocksProjectilesWhenOpen: false,
      openPostWidthMeters: 0.24,
    },
  },
  {
    id: 'wood_tower',
    name: 'Wood Tower',
    category: 'defense',
    description:
      '3×3 wooden watchtower garrisoned with an archer NPC who shoots incoming monsters.',
    gridFootprint: { widthCells: 3, depthCells: 3 },
    dimensions: { width: 2.93, height: 5.5, depth: 3.61 },
    placementMode: 'single',
    primitive: {
      kind: 'tower_block',
      primaryColor: '#6b472a',
      accentColor: '#4a311d',
    },
    wallConnection: {
      enabled: true,
      sides: 'non_front',
      mode: 'auto',
      edgeInsetMeters: 0.22,
    },
    assetKey: 'wood_tower',
    maxHp: 320,
    pathCostWeight: 35,
    autoGarrison: {
      archetypeId: 'npc_tower_archer',
      deckHeightMeters: 2.8,
    },
  },
  {
    id: 'medieval_keep',
    name: 'Medieval Keep',
    category: 'structure',
    description:
      '3×3 fortified limestone-and-timber citadel centerpiece. Defend it against incoming waves!',
    gridFootprint: { widthCells: 3, depthCells: 3 },
    dimensions: { width: 2.98, height: 4.49, depth: 3.11 },
    placementMode: 'single',
    primitive: {
      kind: 'keep_citadel',
      primaryColor: '#c9bea6',
      accentColor: '#9e4733',
    },
    assetKey: 'medieval_keep',
    maxHp: 1000,
    buildableByPlayer: false,
    isCenterBase: true,
    pathCostWeight: 1,
  },
];

/**
 * Player-buildable structures exposed inside BuildPalette in multiplayer Game rooms.
 */
export const PLAYER_BUILDABLE_STRUCTURES: readonly StructureDefinition[] =
  CORE_STRUCTURES.filter((def) => def.buildableByPlayer !== false);

/**
 * Extra multi-cell structures used by Developer Studio Playground to test
 * even/odd footprint snapping and extensible BuildPalette catalogs.
 */
export const SANDBOX_STRUCTURES: readonly StructureDefinition[] = [];

export const PLAYGROUND_STRUCTURES: readonly StructureDefinition[] = [
  ...CORE_STRUCTURES,
  ...SANDBOX_STRUCTURES,
];

export const PLAYGROUND_BUILDABLE_STRUCTURES: readonly StructureDefinition[] =
  PLAYGROUND_STRUCTURES.filter((def) => def.buildableByPlayer !== false);

export const ALL_STRUCTURES: readonly StructureDefinition[] = PLAYGROUND_STRUCTURES;

export const CORE_STRUCTURE_REGISTRY: Readonly<Record<string, StructureDefinition>> =
  Object.fromEntries(CORE_STRUCTURES.map((def) => [def.id, def]));

export const STRUCTURE_REGISTRY: Readonly<Record<string, StructureDefinition>> =
  Object.fromEntries(ALL_STRUCTURES.map((def) => [def.id, def]));

export function getCoreStructureDefinition(id: string): StructureDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(CORE_STRUCTURE_REGISTRY, id)
    ? CORE_STRUCTURE_REGISTRY[id]
    : undefined;
}

export function isCoreStructureId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    Object.prototype.hasOwnProperty.call(CORE_STRUCTURE_REGISTRY, id)
  );
}

export function getStructureDefinition(id: string): StructureDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(STRUCTURE_REGISTRY, id)
    ? STRUCTURE_REGISTRY[id]
    : undefined;
}

export function isValidStructureId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    Object.prototype.hasOwnProperty.call(STRUCTURE_REGISTRY, id)
  );
}
