import type { AssetCategory, AssetDefinition } from './types';

export const DEFAULT_CHARACTER_ASSET_KEY = 'character_settler';

export const CHARACTER_ASSETS: readonly AssetDefinition[] = [
  {
    key: DEFAULT_CHARACTER_ASSET_KEY,
    category: 'character',
    label: 'Settler',
    description:
      'Low-poly medieval villager wearing cloth pants with Idle, Move, and Attack animations.',
    targetHeightMeters: 1.7,
    expectedAnimations: ['Idle', 'Move', 'Attack'],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.4,
      targetHeightRatio: 0.52,
      pedestalSize: 1.2,
      showFacingArrow: true,
    },
  },
];

export const NPC_ASSETS: readonly AssetDefinition[] = [];

export const ITEM_ASSETS: readonly AssetDefinition[] = [];

export const STRUCTURE_ASSETS: readonly AssetDefinition[] = [
  {
    key: 'wood_wall_straight',
    category: 'structure',
    label: 'Wood Wall (Straight)',
    description: '1m wooden palisade wall bay sliced from the Meshy palisade kit.',
    targetHeightMeters: 1.9,
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.0,
      targetHeightRatio: 0.5,
      pedestalSize: 1.4,
      showFacingArrow: false,
    },
  },
  {
    key: 'wood_wall_arm',
    category: 'structure',
    label: 'Wood Wall (Arm)',
    description: '0.5m wooden palisade connector arm used for corners, tees, crosses, and ends.',
    targetHeightMeters: 1.9,
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 2.6,
      targetHeightRatio: 0.5,
      pedestalSize: 1.0,
      showFacingArrow: false,
    },
  },
  {
    key: 'wood_wall_post',
    category: 'structure',
    label: 'Wood Wall (Post)',
    description: 'Stout wooden corner stake anchoring palisade wall junctions and endpoints.',
    targetHeightMeters: 2.05,
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 2.8,
      targetHeightRatio: 0.5,
      pedestalSize: 1.0,
      showFacingArrow: false,
    },
  },
  {
    key: 'wood_tower',
    category: 'structure',
    label: 'Wood Tower',
    description: '2×2 wooden watchtower with front ladder and spiked parapet.',
    targetHeightMeters: 3.2,
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 5.2,
      targetHeightRatio: 0.5,
      pedestalSize: 2.4,
      showFacingArrow: true,
    },
  },
];

export const ASSET_CATALOG: readonly AssetDefinition[] = [
  ...CHARACTER_ASSETS,
  ...NPC_ASSETS,
  ...ITEM_ASSETS,
  ...STRUCTURE_ASSETS,
];

export const ASSET_REGISTRY: Readonly<Record<string, AssetDefinition>> =
  Object.fromEntries(ASSET_CATALOG.map((asset) => [asset.key, asset]));

/**
 * Logical asset keys required before entering a live Palisade match.
 * Adding an NPC, item, or structure with `preloadInMatch: true` automatically
 * includes it in the lobby warm-up and pre-match loading gate.
 */
export const MATCH_PRELOAD_ASSET_KEYS: readonly string[] = ASSET_CATALOG.filter(
  (asset) => asset.preloadInMatch
).map((asset) => asset.key);

export function getAssetDefinition(key: string): AssetDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(ASSET_REGISTRY, key)
    ? ASSET_REGISTRY[key]
    : undefined;
}

export function getAssetsByCategory(
  category: AssetCategory
): readonly AssetDefinition[] {
  return ASSET_CATALOG.filter((asset) => asset.category === category);
}

export function isKnownAssetKey(key: unknown): key is string {
  return (
    typeof key === 'string' &&
    Object.prototype.hasOwnProperty.call(ASSET_REGISTRY, key)
  );
}
