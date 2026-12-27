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
  },
  {
    id: 'pillar',
    name: 'Pillar',
    category: 'support',
    description: 'Tall square support pillar aligned to a single 1m × 1m grid square.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 0.6, height: 1.8, depth: 0.6 },
    placementMode: 'single',
    primitive: {
      kind: 'pillar_column',
      primaryColor: '#c7baa3',
      accentColor: '#8c7e6a',
    },
  },
];

/**
 * Extra multi-cell structures used by Developer Studio Playground to test
 * even/odd footprint snapping and extensible BuildPalette catalogs.
 */
export const SANDBOX_STRUCTURES: readonly StructureDefinition[] = [
  {
    id: 'gate_2x1',
    name: 'Gatehouse',
    category: 'test',
    description: '2×1 cell test archway verifying mixed even/odd axis snapping and rotation.',
    gridFootprint: { widthCells: 2, depthCells: 1 },
    dimensions: { width: 2.0, height: 1.8, depth: 0.55 },
    placementMode: 'single',
    primitive: {
      kind: 'gate_arch',
      primaryColor: '#7a5c3e',
      accentColor: '#4f3a26',
    },
  },
  {
    id: 'watchtower_2x2',
    name: 'Watchtower',
    category: 'test',
    description: '2×2 cell test tower verifying grid-intersection snapping and multi-cell overlap.',
    gridFootprint: { widthCells: 2, depthCells: 2 },
    dimensions: { width: 2.0, height: 2.8, depth: 2.0 },
    placementMode: 'single',
    primitive: {
      kind: 'tower_block',
      primaryColor: '#9c9284',
      accentColor: '#6b6358',
    },
  },
];

export const PLAYGROUND_STRUCTURES: readonly StructureDefinition[] = [
  ...CORE_STRUCTURES,
  ...SANDBOX_STRUCTURES,
];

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
