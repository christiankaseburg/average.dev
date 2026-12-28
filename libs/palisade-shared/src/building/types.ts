export type StructureCategory = 'defense' | 'support' | 'structure' | 'test';

export type PlacementMode = 'single' | 'line';

export type StructurePrimitiveKind =
  | 'wall_box'
  | 'pillar_column'
  | 'gate_arch'
  | 'tower_block';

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

export interface StructureDefinition {
  id: string;
  name: string;
  category: StructureCategory;
  description: string;
  gridFootprint: StructureGridFootprint;
  dimensions: StructureDimensions;
  placementMode: PlacementMode;
  primitive: StructurePrimitiveSpec;
  assetKey?: string;
  modelUrl?: string;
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
