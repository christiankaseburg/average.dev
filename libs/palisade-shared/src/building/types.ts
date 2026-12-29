export type StructureCategory = 'defense' | 'support' | 'structure' | 'test';

export type PlacementMode = 'single' | 'line';

export type StructurePrimitiveKind =
  | 'wall_box'
  | 'tower_block'
  | 'gate_frame'
  | 'keep_citadel';

export interface StructureGridFootprint {
  widthCells: number;
  depthCells: number;
}

export interface StructureDimensions {
  width: number;
  height: number;
  depth: number;
}

export interface StructurePrimitiveSpec {
  kind: StructurePrimitiveKind;
  primaryColor: string;
  accentColor: string;
}

export type WallConnectionSides = 'all' | 'x_ends' | 'non_front';

export type WallConnectionMode = 'auto' | 'model';

export interface WallAssetKeys {
  straight: string;
  arm?: string;
  post?: string;
}

export interface StructureWallConnectionConfig {
  /** Whether adjacent walls connect to this structure. Defaults to true when config is present. */
  enabled?: boolean;
  /** Marks this structure as an auto-tiling wall segment (end, straight, corner, tee, cross). */
  actsAsWall?: boolean;
  /** Which local footprint edges accept wall connections. */
  sides: WallConnectionSides;
  /**
   * 'auto' (default for primitives): adjacent walls procedurally bridge `edgeInsetMeters` into this structure.
   * 'model' (default when `modelUrl` is set): the 3D model owns its seam flush at the cell boundary (0m procedural inset).
   */
  mode?: WallConnectionMode;
  /** Distance in meters from the cell boundary to the solid mesh face when `mode === 'auto'`. */
  edgeInsetMeters: number;
}

export interface StructureAutoGarrisonSpec {
  readonly archetypeId: string;
  readonly deckHeightMeters: number;
}

export interface StructureInteractionSpec {
  readonly interactionId: string;
  readonly defaultState: string;
  readonly blocksMovementWhenOpen?: boolean;
  readonly blocksProjectilesWhenOpen?: boolean;
  readonly openPostWidthMeters?: number;
}

export interface StructureDefinition {
  id: string;
  name: string;
  category: StructureCategory;
  description: string;
  gridFootprint: StructureGridFootprint;
  dimensions: StructureDimensions;
  placementMode: PlacementMode;
  primitive: StructurePrimitiveSpec;
  wallConnection?: StructureWallConnectionConfig;
  assetKey?: string;
  wallAssetKeys?: WallAssetKeys;
  modelUrl?: string;
  maxHp: number;
  buildableByPlayer?: boolean;
  isCenterBase?: boolean;
  pathCostWeight?: number;
  autoGarrison?: StructureAutoGarrisonSpec;
  interaction?: StructureInteractionSpec;
}

export interface StructureSnapshot {
  id: string;
  structureId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  ownerSessionId: string;
  createdAt: number;
  hp?: number;
  maxHp?: number;
  interactionState?: string;
}

export interface StructurePlacementInput {
  structureId: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface PlaceStructuresPayload {
  placements: StructurePlacementInput[];
}

export interface RemoveStructurePayload {
  structureId: string;
}
