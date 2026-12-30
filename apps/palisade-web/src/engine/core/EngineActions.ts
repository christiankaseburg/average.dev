import type {
  BuildRejectedEventPayload,
  CombatHitEventPayload,
  NpcAttackEventPayload,
  NpcBuffPulseEventPayload,
  NpcCombatSnapshot,
  NpcHazardZoneEventPayload,
  NpcSpecialAttackEventPayload,
  PlayerSkillCastEventPayload,
  PlayerSkillImpactEventPayload,
  PlayerSkillLaunchEventPayload,
  ProjectileImpactEventPayload,
  ProjectileSnapshot,
  ResourceNodeSnapshot,
  StructureAttackEventPayload,
  StructureDestroyedEventPayload,
  StructureHitEventPayload,
  StructureSnapshot,
  StructureUpgradedEventPayload,
  WeaponId,
  WeaponStyle,
} from '@average.dev/palisade-shared';
import type { CameraModeCapabilities, CameraModeId } from '../camera/CameraMode';
import type { ControlLockScope } from '../input/ControlsLock';
import type { BuildPreviewState, RenderPlayerCharacter } from './SceneLayer';

export type {
  MinimapNpcMarker,
  MinimapPlayerMarker,
  MinimapResourceMarker,
  MinimapSnapshot,
  MinimapStructureMarker,
} from '../minimap/MinimapTypes';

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
      weaponId?: WeaponId;
      aimYaw?: number;
    }
  | { type: 'evt:combat:hit'; payload: CombatHitEventPayload }
  | { type: 'evt:npc:attack'; payload: NpcAttackEventPayload }
  | { type: 'evt:npc:special_attack'; payload: NpcSpecialAttackEventPayload }
  | { type: 'evt:npc:buff_pulse'; payload: NpcBuffPulseEventPayload }
  | { type: 'evt:npc:hazard_zone'; payload: NpcHazardZoneEventPayload }
  | { type: 'evt:player:skill_cast'; payload: PlayerSkillCastEventPayload }
  | { type: 'evt:player:skill_launch'; payload: PlayerSkillLaunchEventPayload }
  | { type: 'evt:player:skill_impact'; payload: PlayerSkillImpactEventPayload }
  | {
      type: 'evt:player:footstep';
      payload: { x: number; y: number; z: number; intensity: 'step' | 'land' };
    }
  | { type: 'evt:projectile:impact'; payload: ProjectileImpactEventPayload }
  | { type: 'evt:structure:hit'; payload: StructureHitEventPayload }
  | { type: 'evt:structure:destroyed'; payload: StructureDestroyedEventPayload }
  | { type: 'evt:structure:upgraded'; payload: StructureUpgradedEventPayload }
  | { type: 'evt:structure:attack'; payload: StructureAttackEventPayload };

/**
 * Redux-style discriminated command union accepted by GameEngine.dispatch().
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
  | { type: 'build/previewUpdated'; preview: BuildPreviewState | null }
  | { type: 'build/structureSelected'; structureId: string | null }
  | { type: 'build/structuresSelected'; structureIds: readonly string[] }
  | { type: 'build/structureHovered'; structureId: string | null }
  | { type: 'world/spawnGateSynced'; open: boolean }
  | { type: 'build/inputModeChanged'; active: boolean }
  | { type: 'ui/inputSuspendedSet'; suspended: boolean }
  | {
      type: 'controls/lockSet';
      reason: string;
      locked: boolean;
      scopes?: readonly ControlLockScope[];
    }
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

/**
 * Low-frequency UI state exposed by GameEngine for React useSyncExternalStore consumers.
 */
export interface EngineUiSnapshot {
  cameraMode: CameraModeId;
  isPointerLocked: boolean;
  cameraCapabilities: CameraModeCapabilities;
}
