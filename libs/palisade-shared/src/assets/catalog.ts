import type { AssetCategory, AssetDefinition, ColorSwatchPreset } from './types';

export const DEFAULT_CHARACTER_ASSET_KEY = 'character_base';

export const DEFAULT_CHARACTER_SKIN_COLOR = '#DCAA82';
export const DEFAULT_SUBLIGACULUM_COLOR = '#7A634B';

export type SkinTonePreset = ColorSwatchPreset;
export type SubligaculumColorPreset = ColorSwatchPreset;

export const CHARACTER_SKIN_COLOR_PRESETS: readonly SkinTonePreset[] = [
  { id: 'porcelain', label: 'Porcelain', hex: '#F2D3BC' },
  { id: 'fair', label: 'Fair', hex: '#E8BE9E' },
  { id: 'tan', label: 'Tan (Default)', hex: '#DCAA82' },
  { id: 'olive', label: 'Olive', hex: '#C68E64' },
  { id: 'bronze', label: 'Bronze', hex: '#A46C46' },
  { id: 'umber', label: 'Umber', hex: '#7A4B2E' },
  { id: 'espresso', label: 'Espresso', hex: '#4E2F1E' },
];

export const SUBLIGACULUM_COLOR_PRESETS: readonly SubligaculumColorPreset[] = [
  { id: 'linen', label: 'Linen', hex: '#C8B9A1' },
  { id: 'burlap', label: 'Burlap (Default)', hex: '#7A634B' },
  { id: 'bark', label: 'Bark', hex: '#563E2C' },
  { id: 'charcoal', label: 'Charcoal', hex: '#3A3B3E' },
  { id: 'forest', label: 'Forest', hex: '#3F5D46' },
  { id: 'crimson', label: 'Crimson', hex: '#7E2E2B' },
  { id: 'indigo', label: 'Indigo', hex: '#33486B' },
];

export const CHARACTER_ASSETS: readonly AssetDefinition[] = [
  {
    key: DEFAULT_CHARACTER_ASSET_KEY,
    category: 'character',
    label: 'Base Character',
    description:
      'Sculpted 1.7m base character with modular loincloth slot, customizable skin tone, and smooth Idle, Move, and Attack animations.',
    targetHeightMeters: 1.7,
    scaleArchetype: 'character_human',
    expectedAnimations: ['Idle', 'Move', 'Attack'],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.4,
      targetHeightRatio: 0.52,
      pedestalSize: 1.2,
      showFacingArrow: true,
    },
    customizableMaterials: [
      {
        slotId: 'skin',
        label: 'Skin Tone',
        materialNames: ['Character_Skin'],
        defaultColor: DEFAULT_CHARACTER_SKIN_COLOR,
        presets: CHARACTER_SKIN_COLOR_PRESETS,
      },
      {
        slotId: 'subligaculum',
        label: 'Subligaculum',
        materialNames: ['Character_Cloth'],
        defaultColor: DEFAULT_SUBLIGACULUM_COLOR,
        presets: SUBLIGACULUM_COLOR_PRESETS,
      },
    ],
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
    scaleArchetype: 'wall_palisade',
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
    scaleArchetype: 'wall_palisade',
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
    scaleArchetype: 'wall_palisade',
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
    description: '3×3 wooden watchtower with front ladder and spiked parapet.',
    targetHeightMeters: 5.5,
    scaleArchetype: 'tower_watch',
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 8.8,
      targetHeightRatio: 0.48,
      pedestalSize: 3.6,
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

export function getDefaultMaterialColors(
  asset: AssetDefinition | undefined
): Record<string, string> {
  const defaults: Record<string, string> = {};
  for (const slot of asset?.customizableMaterials ?? []) {
    for (const materialName of slot.materialNames) {
      defaults[materialName] = slot.defaultColor;
    }
  }
  return defaults;
}

/**
 * Resolves logical customization slot colors (e.g. `{ skin, subligaculum }`) into
 * a GLTF material-name color override map for the given asset definition.
 */
export function resolveSlotMaterialColors(
  asset: AssetDefinition | undefined,
  slotColors: Readonly<Record<string, string | undefined>>,
  baseMaterialColors?: Readonly<Record<string, string>>
): Record<string, string> {
  const resolved: Record<string, string> = {
    ...getDefaultMaterialColors(asset),
    ...baseMaterialColors,
  };
  for (const slot of asset?.customizableMaterials ?? []) {
    const color = slotColors[slot.slotId];
    if (color !== undefined) {
      for (const materialName of slot.materialNames) {
        resolved[materialName] = color;
      }
    }
  }
  return resolved;
}

export function isKnownAssetKey(key: unknown): key is string {
  return (
    typeof key === 'string' &&
    Object.prototype.hasOwnProperty.call(ASSET_REGISTRY, key)
  );
}
