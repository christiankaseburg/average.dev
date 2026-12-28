import type { ScaleArchetypeId } from './scaleStandards';

export type AssetCategory = 'character' | 'npc' | 'item' | 'structure';

export type CharacterClipName = 'Idle' | 'Move' | 'Attack';

export interface AssetBoundsMetadata {
  width: number;
  height: number;
  depth: number;
  min: [number, number, number];
  max: [number, number, number];
}

/**
 * Optional framing hints for Developer Studio model viewers.
 */
export interface AssetPreviewConfig {
  cameraDistance?: number;
  targetHeightRatio?: number;
  pedestalSize?: number;
  showFacingArrow?: boolean;
}

/**
 * Optional socket attachment metadata for future items previewed on characters/NPCs
 * (e.g. drinking a potion vs sword slash inside HandSocket.R).
 */
export interface ItemAttachmentSpec {
  socketName: string;
  preferredCharacterClip?: string;
}

export interface ColorSwatchPreset {
  readonly id: string;
  readonly label: string;
  readonly hex: string;
}

/**
 * Declarative metadata describing an editable material slot on an asset.
 * Consumed by customization editors (e.g. Character Viewer) and preference defaults,
 * keeping rendering engines free of model-specific material checks.
 */
export interface CustomizableMaterialDefinition {
  readonly slotId: string;
  readonly label: string;
  readonly materialNames: readonly string[];
  readonly defaultColor: string;
  readonly presets: readonly ColorSwatchPreset[];
}

/**
 * Generic per-instance overrides applied when loading or updating any 3D asset.
 * Keyed by exact GLTF material name (e.g. { Character_Skin: '#DCAA82' }).
 */
export interface ModelInstanceOverrides {
  readonly materialColors?: Readonly<Record<string, string>>;
}

export interface AssetDefinition {
  key: string;
  category: AssetCategory;
  label: string;
  description: string;
  targetHeightMeters: number;
  scaleArchetype?: ScaleArchetypeId;
  expectedAnimations: readonly string[];
  preloadInMatch: boolean;
  preview?: AssetPreviewConfig;
  itemAttachment?: ItemAttachmentSpec;
  customizableMaterials?: readonly CustomizableMaterialDefinition[];
}
