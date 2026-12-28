export type AssetCategory = 'character' | 'npc' | 'item' | 'structure';

export type CharacterClipName = 'Idle' | 'Move' | 'Attack';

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

export interface AssetDefinition {
  key: string;
  category: AssetCategory;
  label: string;
  description: string;
  targetHeightMeters: number;
  expectedAnimations: readonly string[];
  preloadInMatch: boolean;
  preview?: AssetPreviewConfig;
  itemAttachment?: ItemAttachmentSpec;
}
