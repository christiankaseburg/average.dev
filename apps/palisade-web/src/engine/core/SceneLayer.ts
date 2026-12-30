import type * as THREE from 'three';
import type {
  BuildGearLoadout,
  CharacterBuildType,
  NpcCombatSnapshot,
  PlacementEvaluationStatus,
  PlayerAction,
  ProjectileSnapshot,
  ResourceNodeSnapshot,
  SkillId,
  StructureDefinition,
  StructureSnapshot,
  WallConnectionProfile,
  WeaponId,
  WeaponStyle,
} from '@average.dev/palisade-shared';
import type { EngineEvent } from './EngineActions';
import type { AppliedGraphicsSettings } from './GraphicsConfig';
import type { RenderPoseRegistry } from './RenderPoseRegistry';

export interface RenderPlayerCharacter {
  sessionId: string;
  name: string;
  color: string;
  skinTone?: string;
  subligaculumColor?: string;
  hairColor?: string;
  hairAssetKey?: string | null;
  facialHairAssetKey?: string | null;
  gear?: BuildGearLoadout;
  buildName?: string;
  loadoutWeaponIds?: readonly WeaponId[];
  specialSkillId?: SkillId | null;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  vx?: number;
  vz?: number;
  action?: PlayerAction;
  weaponStyle?: WeaponStyle;
  weaponId?: WeaponId;
  hp?: number;
  maxHp?: number;
  alive?: boolean;
  spectating?: boolean;
  buildType?: CharacterBuildType;
  lastInputSeq?: number;
  isLocal?: boolean;
}

export interface BuildPreviewPlacement {
  x: number;
  z: number;
  rotationY: number;
  isValid: boolean;
  status?: PlacementEvaluationStatus;
  structure?: StructureDefinition;
  wallConnection?: WallConnectionProfile;
}

export interface BuildPreviewState {
  active: boolean;
  structure: StructureDefinition | null;
  placements: BuildPreviewPlacement[];
}

export interface WorldRenderState {
  players: RenderPlayerCharacter[];
  mapId?: string;
  resources?: ResourceNodeSnapshot[];
  structures?: StructureSnapshot[];
  projectiles?: ProjectileSnapshot[];
  npcs?: NpcCombatSnapshot[];
  buildPreview?: BuildPreviewState | null;
  selectedStructureId?: string | null;
  selectedStructureIds?: readonly string[];
  hoveredStructureId?: string | null;
  spawnGateOpen?: boolean;
  showBuildGrid?: boolean;
  showCollisionDebug?: boolean;
}

export type WorldStateKey = keyof WorldRenderState;

export interface AimReticleState {
  visible: boolean;
  x: number;
  y: number;
  z: number;
}

export interface LayerRenderStats {
  mapPropCount?: number;
  resourceCount?: number;
  instancedBatchCount?: number;
}

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  poses?: RenderPoseRegistry;
  getAimReticleState?: () => Readonly<AimReticleState>;
  emitEvent?: (event: EngineEvent) => void;
}

/**
 * Contract for composable, isolated Three.js scene layers.
 * Layers subscribe only to the state slices and transient events they need,
 * and opt into onTick() only when they require per-frame updates.
 */
export interface SceneLayer {
  readonly id: string;
  readonly subscribedStates?: readonly WorldStateKey[];
  readonly subscribedEvents?: readonly EngineEvent['type'][];
  init(ctx: SceneContext): void;
  onStateChange?(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void;
  onEvent?(event: EngineEvent, state: WorldRenderState): void;
  onTick?(dtSeconds: number, state: WorldRenderState): void;
  onGraphicsSettingsChanged?(settings: AppliedGraphicsSettings): void;
  getRenderStats?(): LayerRenderStats;
  pickStructure?(raycaster: THREE.Raycaster): string | null;
  dispose(): void;
}
