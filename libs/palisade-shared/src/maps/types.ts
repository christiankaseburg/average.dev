import type { ScaleArchetypeId } from '../assets';
import type { GameModeId } from '../world';

export type { GameModeId };
export { isGameModeId } from '../world';

export type MapThemeId = 'studio_uv' | 'greek_wilderness' | 'ancient_duel_ruins';

export type MapGroundKind = 'uv_grid' | 'painted_terrain' | 'floating_island';

export type MapSkyBackdropId = 'mediterranean_cloud_void';

export interface MapVoidFallSpec {
  readonly deckRadiusMeters: number;
  readonly killY: number;
  readonly outerAirRadiusMeters?: number;
}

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

export interface MapPostProcessingSpec {
  readonly bloomStrength?: number;
  readonly bloomThreshold?: number;
  readonly bloomRadius?: number;
}

export interface MapAmbientMotesSpec {
  readonly color: string;
  readonly count: number;
  readonly radius: number;
  readonly minY: number;
  readonly maxY: number;
  readonly riseSpeed: number;
}

export interface MapAtmosphereSpec {
  readonly shadowFrustumHalfExtent?: number;
  readonly distanceShadowTint?: string;
  readonly distanceShadowStrength?: number;
  readonly cloudShadowStrength?: number;
  readonly ambientMotes?: MapAmbientMotesSpec;
}

export interface MapSurfaceFootstepsSpec {
  readonly dustColor: string;
  readonly opacity?: number;
}

export interface MapDeckTextureSpec {
  readonly style: 'ancient_stone_tiles';
  readonly radiusMeters: number;
  readonly primaryStoneHex?: string;
  readonly secondaryStoneHex?: string;
  readonly accentGoldHex?: string;
  readonly mossTintHex?: string;
}

export interface MapFloatingRocksSpec {
  readonly assetKey?: string;
  readonly count: number;
  readonly minRadius: number;
  readonly maxRadius: number;
  readonly minY: number;
  readonly maxY: number;
  readonly rockColorHex?: string;
  readonly distanceShadowTint?: string;
  readonly distanceShadowStrength?: number;
}

export interface MapObjectWindFlutterSpec {
  readonly materialNameContains: string;
  readonly amplitude: number;
  readonly frequency: number;
  readonly pinTopY: number;
  readonly spanY: number;
}

export interface MapObjectEmissivePulseSpec {
  readonly materialNameContains: string;
  readonly baseIntensity: number;
  readonly pulseAmplitude: number;
  readonly speed: number;
}

export interface MapObjectCrystalSpinGlowSpec {
  readonly materialNameContains: string;
  readonly spinSpeed: number;
  readonly bobAmplitude: number;
  readonly bobSpeed: number;
  readonly hoverOffset?: number;
  readonly tiltAmplitude?: number;
  readonly pivotY?: number;
  readonly coreColorHex: string;
  readonly facetTintHex: string;
  readonly rimColorHex: string;
  readonly glowIntensity: number;
  readonly haloRadius?: number;
  readonly haloColorHex?: string;
  readonly cradleGlowY?: number;
  readonly cradleGlowRadius?: number;
  readonly groundGlowRadius?: number;
}

export interface MapObjectShaderEffectsSpec {
  readonly windFlutter?: MapObjectWindFlutterSpec;
  readonly emissivePulse?: MapObjectEmissivePulseSpec;
  readonly crystalSpinGlow?: MapObjectCrystalSpinGlowSpec;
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
  readonly postProcessing?: MapPostProcessingSpec;
  readonly atmosphere?: MapAtmosphereSpec;
  readonly surfaceFootsteps?: MapSurfaceFootstepsSpec;
}

export interface MapGroundSpec {
  readonly kind: MapGroundKind;
  readonly outerMargin: number;
  readonly terrainCellSize?: number;
  readonly palette?: Readonly<Record<string, TerrainBrushPaletteEntry>>;
  readonly rows?: readonly string[];
  readonly noiseSeed?: number;
  readonly islandAssetKey?: string;
  readonly skyBackdrop?: MapSkyBackdropId;
  readonly deckTexture?: MapDeckTextureSpec;
  readonly floatingRocks?: MapFloatingRocksSpec;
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
  readonly shaderEffects?: MapObjectShaderEffectsSpec;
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

export interface MapSectorDefinition {
  readonly sectorIndex: 0 | 1 | 2 | 3;
  readonly label: string;
  readonly defaultColorHex: string;
  readonly playableBounds: MapZoneRect;
  readonly buildBounds: MapZoneRect;
  readonly playerSpawn: { readonly x: number; readonly z: number };
  readonly objectivePos: {
    readonly x: number;
    readonly z: number;
    readonly rotationY: number;
  };
  readonly spawnGatewayPos: {
    readonly x: number;
    readonly z: number;
    readonly rotationY: number;
  };
  readonly monsterSpawnPos: { readonly x: number; readonly z: number };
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
  readonly voidFall?: MapVoidFallSpec;
  readonly playerSpawnCenter: MapPlayerSpawnCenter;
  readonly npcSpawnZones: readonly MapSpawnZone[];
  readonly noBuildZones: readonly MapZoneRect[];
  readonly sectors?: readonly MapSectorDefinition[];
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
