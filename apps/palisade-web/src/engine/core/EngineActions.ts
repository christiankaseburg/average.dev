import type {
  BuildRejectedEventPayload,
  CombatHitEventPayload,
  NpcAttackEventPayload,
  NpcCombatSnapshot,
  NpcRole,
  NpcSpecialAttackEventPayload,
  ProjectileSnapshot,
  ResourceNodeSnapshot,
  StructureDestroyedEventPayload,
  StructureHitEventPayload,
  StructureSnapshot,
  Vec3,
  WeaponStyle,
} from '@average.dev/palisade-shared';
import type { CameraModeCapabilities, CameraModeId } from '../camera/CameraMode';
import type { BuildPreviewState, RenderPlayerCharacter } from './SceneLayer';

export type LocalSimulationMode = 'none' | 'local' | 'networked';

/**
 * Transient events broadcast to subscribed SceneLayers without polluting WorldRenderState.
 */
export type EngineEvent =
  | { type: 'evt:build:rejected'; payload: BuildRejectedEventPayload }
  | { type: 'evt:camera:modeChanged'; mode: CameraModeId }
  | {
      type: 'evt:player:attack';
      sessionId: string;
      comboStep?: 1 | 2;
      buffered?: boolean;
      weaponStyle?: WeaponStyle;
      aimYaw?: number;
    }
  | { type: 'evt:combat:hit'; payload: CombatHitEventPayload }
  | { type: 'evt:npc:attack'; payload: NpcAttackEventPayload }
  | { type: 'evt:npc:special_attack'; payload: NpcSpecialAttackEventPayload }
  | { type: 'evt:structure:hit'; payload: StructureHitEventPayload }
  | { type: 'evt:structure:destroyed'; payload: StructureDestroyedEventPayload };

/**
 * Redux-style discriminated command union accepted by PalisadeEngine.dispatch().
 */
export type EngineAction =
  | { type: 'world/playersSynced'; players: RenderPlayerCharacter[] }
  | { type: 'world/mapSynced'; mapId: string; resources?: ResourceNodeSnapshot[] }
  | { type: 'world/resourcesSynced'; resources: ResourceNodeSnapshot[] }
  | {
      type: 'world/structuresSynced';
      structures: StructureSnapshot[];
      layoutChanged?: boolean;
    }
  | { type: 'world/projectilesSynced'; projectiles: ProjectileSnapshot[] }
  | { type: 'world/npcsSynced'; npcs: NpcCombatSnapshot[] }
  | { type: 'world/aimPointUpdated'; point: Vec3 | null }
  | { type: 'build/previewUpdated'; preview: BuildPreviewState | null }
  | { type: 'build/structureSelected'; structureId: string | null }
  | { type: 'build/structureHovered'; structureId: string | null }
  | { type: 'build/inputModeChanged'; active: boolean }
  | { type: 'ui/inputSuspendedSet'; suspended: boolean }
  | { type: 'debug/optionsUpdated'; showBuildGrid?: boolean; showCollisionDebug?: boolean }
  | { type: 'camera/modeSet'; mode: CameraModeId }
  | { type: 'camera/reset' }
  | { type: 'simulation/modeSet'; mode: LocalSimulationMode }
  | { type: 'event/emitted'; event: EngineEvent };

/**
 * Snapshot of renderer and simulation metrics polled on-demand by the F3 Performance Debug Window.
 */
export interface EngineDebugStats {
  fps: number;
  frameTimeMs: number;
  maxFrameTimeMs: number;
  drawCalls: number;
  triangles: number;
  lines: number;
  points: number;
  geometries: number;
  textures: number;
  programs: number;
  mapId: string;
  mapSize: number;
  playerCount: number;
  structureCount: number;
  npcCount: number;
  projectileCount: number;
  resourceCount: number;
  mapPropCount: number;
  instancedBatchCount: number;
}

export interface MinimapPlayerMarker {
  sessionId: string;
  x: number;
  z: number;
  rotationY: number;
  color: string;
  alive: boolean;
  isLocal: boolean;
}

export interface MinimapNpcMarker {
  id: string;
  x: number;
  z: number;
  alive: boolean;
  role?: NpcRole;
  isBoss?: boolean;
}

export interface MinimapStructureMarker {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  widthCells: number;
  depthCells: number;
  isCenterBase?: boolean;
}

export interface MinimapResourceMarker {
  id: string;
  resourceType: 'wood' | 'stone';
  x: number;
  z: number;
  depleted: boolean;
}

/**
 * Lightweight 2D snapshot read at ~20Hz by the cached-canvas Minimap HUD.
 * Avoids React re-renders and adds zero WebGL draw calls.
 */
export interface MinimapSnapshot {
  mapId: string;
  mapName: string;
  mapSize: number;
  cameraYaw: number;
  players: MinimapPlayerMarker[];
  npcs: MinimapNpcMarker[];
  structures: MinimapStructureMarker[];
  resources: MinimapResourceMarker[];
}

/**
 * Low-frequency UI state exposed by PalisadeEngine for React useSyncExternalStore consumers.
 */
export interface EngineUiSnapshot {
  cameraMode: CameraModeId;
  isPointerLocked: boolean;
  cameraCapabilities: CameraModeCapabilities;
}
