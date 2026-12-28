import type {
  BuildRejectedEventPayload,
  CombatHitEventPayload,
  NpcCombatSnapshot,
  ProjectileSnapshot,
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
  | { type: 'evt:combat:hit'; payload: CombatHitEventPayload };

/**
 * Redux-style discriminated command union accepted by PalisadeEngine.dispatch().
 */
export type EngineAction =
  | { type: 'world/playersSynced'; players: RenderPlayerCharacter[] }
  | { type: 'world/structuresSynced'; structures: StructureSnapshot[] }
  | { type: 'world/projectilesSynced'; projectiles: ProjectileSnapshot[] }
  | { type: 'world/npcsSynced'; npcs: NpcCombatSnapshot[] }
  | { type: 'world/aimPointUpdated'; point: Vec3 | null }
  | { type: 'build/previewUpdated'; preview: BuildPreviewState | null }
  | { type: 'build/structureSelected'; structureId: string | null }
  | { type: 'build/structureHovered'; structureId: string | null }
  | { type: 'build/inputModeChanged'; active: boolean }
  | { type: 'camera/modeSet'; mode: CameraModeId }
  | { type: 'camera/reset' }
  | { type: 'simulation/modeSet'; mode: LocalSimulationMode }
  | { type: 'event/emitted'; event: EngineEvent };

/**
 * Low-frequency UI state exposed by PalisadeEngine for React useSyncExternalStore consumers.
 */
export interface EngineUiSnapshot {
  cameraMode: CameraModeId;
  isPointerLocked: boolean;
  cameraCapabilities: CameraModeCapabilities;
}
