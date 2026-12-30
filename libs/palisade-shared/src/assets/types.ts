import type { ScaleArchetypeId } from './scaleStandards';

export type AssetCategory = 'character' | 'npc' | 'item' | 'structure' | 'map';

export type CharacterClipName =
  | 'Idle'
  | 'Walk'
  | 'Run'
  | 'Attack_Punch_1'
  | 'Attack_Punch_2'
  | 'Attack_Sword_1'
  | 'Attack_Sword_2'
  | 'Attack_Bow_Shot'
  | 'Attack_Mage_1'
  | 'Attack_Mage_2'
  | 'Cast_Inferno_Ascension';

export type CharacterSocketName =
  | 'HairSocket'
  | 'FacialHairSocket'
  | 'HelmSocket'
  | 'CapeSocket'
  | 'BackSocket'
  | 'BodySocket'
  | 'WaistSocket'
  | 'HandSocket.R'
  | 'HandSocket.L'
  | 'ShieldSocket.L'
  | 'BootSocket.L'
  | 'BootSocket.R';

export type CharacterBodyRegion =
  | 'head'
  | 'torso'
  | 'hands'
  | 'pelvis'
  | 'legs_default'
  | 'upper_legs'
  | 'feet';

export type EquipmentSlotId =
  | 'hair'
  | 'facialHair'
  | 'helm'
  | 'body'
  | 'legs'
  | 'boots'
  | 'cape'
  | 'gloves'
  | 'belt'
  | 'mainHand'
  | 'offHand';

export type EquipmentAttachmentMode = 'socket' | 'skinned' | 'both';

export interface CharacterSocketDefinition {
  readonly name: CharacterSocketName;
  readonly label: string;
  readonly parentBone: string;
  readonly attachmentMode: EquipmentAttachmentMode;
  readonly supportedGear: readonly string[];
  readonly gizmoColor: string;
}

export interface CharacterBodyRegionDefinition {
  readonly regionId: CharacterBodyRegion;
  readonly meshName: string;
  readonly label: string;
}

export interface EquipmentAttachmentSpec {
  readonly slot: EquipmentSlotId;
  readonly mode: 'socket' | 'skinned';
  readonly socketName?: CharacterSocketName;
  readonly hidesBodyRegions?: readonly CharacterBodyRegion[];
  readonly hidesSlots?: readonly EquipmentSlotId[];
}

export interface AttackComboStep {
  readonly clipName: CharacterClipName;
  /** Normalized progress (0..1) where the next combo hit cross-fades in. */
  readonly comboCancelProgress: number;
  readonly crossFadeSeconds: number;
}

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
  packId?: string;
  label: string;
  description: string;
  targetHeightMeters: number;
  scaleArchetype?: ScaleArchetypeId;
  expectedAnimations: readonly string[];
  preloadInMatch: boolean;
  preview?: AssetPreviewConfig;
  itemAttachment?: ItemAttachmentSpec;
  customizableMaterials?: readonly CustomizableMaterialDefinition[];
  sockets?: readonly CharacterSocketDefinition[];
  bodyRegions?: readonly CharacterBodyRegionDefinition[];
  comboChains?: Readonly<Record<string, readonly AttackComboStep[]>>;
  equipment?: EquipmentAttachmentSpec;
}
