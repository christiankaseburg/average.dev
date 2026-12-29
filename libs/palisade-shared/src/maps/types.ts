import type { ScaleArchetypeId } from '../assets/scaleStandards';

export type GameModeId = 'survivor' | 'sandbox';

export type MapThemeId = 'studio_uv' | 'greek_wilderness';

export type MapGroundKind = 'uv_grid' | 'painted_terrain';

export type ResourceType = 'wood' | 'stone';

export type MapObjectCategory =
  | 'tree'
  | 'rock'
  | 'cliff'
  | 'ruin'
  | 'foliage'
  | 'ground_prop';

export interface TerrainBrushPaletteEntry {
  readonly label: string;
  readonly colorHex: string;
  readonly detailColorHex: string;
}

export interface MapEnvironmentSpec {
  readonly backgroundColor: string;
  readonly fogColor: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly skyLightColor: string;
  readonly groundLightColor: string;
  readonly sunColor: string;
  readonly sunIntensity: number;
  readonly sunPosition: readonly [number, number, number];
  readonly rimColor: string;
  readonly rimIntensity: number;
}

export interface MapGroundSpec {
  readonly kind: MapGroundKind;
  readonly outerMargin: number;
  readonly terrainCellSize?: number;
  readonly palette?: Readonly<Record<string, TerrainBrushPaletteEntry>>;
  readonly rows?: readonly string[];
  readonly noiseSeed?: number;
}

export type MapObjectColliderSpec =
  | { readonly shape: 'none' }
  | { readonly shape: 'circle'; readonly radius: number; readonly height: number }
  | {
      readonly shape: 'box';
      readonly width: number;
      readonly depth: number;
      readonly height: number;
    };

export interface MapObjectDefinition {
  readonly id: string;
  readonly label: string;
  readonly category: MapObjectCategory;
  readonly assetKey: string;
  readonly depletedObjectId?: string;
  readonly scaleArchetype: ScaleArchetypeId;
  readonly collider: MapObjectColliderSpec;
  readonly blocksMovement: boolean;
  readonly blocksProjectiles: boolean;
  readonly blocksBuilding: boolean;
  readonly buildRadiusMeters?: number;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly instanced: boolean;
}

export interface MapPropPlacement {
  readonly id: string;
  readonly objectId: string;
  readonly x: number;
  readonly y?: number;
  readonly z: number;
  readonly rotationY: number;
  readonly scale: number;
}

export interface MapResourceSpawn {
  readonly id: string;
  readonly resourceType: ResourceType;
  readonly objectId: string;
  readonly x: number;
  readonly z: number;
  readonly rotationY: number;
  readonly scale: number;
  readonly maxAmount: number;
}

export interface ResourceNodeSnapshot {
  readonly id: string;
  readonly resourceType: ResourceType;
  readonly objectId: string;
  readonly x: number;
  readonly z: number;
  readonly rotationY: number;
  readonly scale: number;
  readonly remaining: number;
  readonly maxAmount: number;
}

export interface MapZoneRect {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface MapSpawnZone {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface MapPlayerSpawnCenter {
  readonly x: number;
  readonly z: number;
  readonly safeRadius: number;
}

export interface MapDefinition {
  readonly version: 1;
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly theme: MapThemeId;
  readonly assetPackId: string;
  readonly supportedModes: readonly GameModeId[];
  readonly defaultGameMode: GameModeId;
  readonly playableSize: number;
  readonly maxPlayers: number;
  readonly recommendedMaxNpcs: number;
  readonly environment: MapEnvironmentSpec;
  readonly ground: MapGroundSpec;
  readonly playerSpawnCenter: MapPlayerSpawnCenter;
  readonly npcSpawnZones: readonly MapSpawnZone[];
  readonly noBuildZones: readonly MapZoneRect[];
  readonly props: readonly MapPropPlacement[];
  readonly resources: readonly MapResourceSpawn[];
}

export interface MapValidationResult {
  readonly valid: boolean;
  readonly errors: string[];
}

export interface MapSummary {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly theme: MapThemeId;
  readonly playableSize: number;
  readonly maxPlayers: number;
  readonly recommendedMaxNpcs: number;
  readonly supportedModes: readonly GameModeId[];
  readonly defaultGameMode: GameModeId;
}

export function isGameModeId(value: unknown): value is GameModeId {
  return value === 'survivor' || value === 'sandbox';
}
