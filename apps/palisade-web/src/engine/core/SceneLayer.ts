import type * as THREE from 'three';
import type {
  CharacterBuildType,
  NpcCombatSnapshot,
  PlacementEvaluationStatus,
  PlayerAction,
  ProjectileSnapshot,
  ResourceNodeSnapshot,
  StructureDefinition,
  StructureSnapshot,
  Vec3,
  WallConnectionProfile,
  WeaponStyle,
} from '@average.dev/palisade-shared';
import type { EngineEvent } from './EngineActions';

export interface RenderPlayerCharacter {
  sessionId: string;
  name: string;
  color: string;
  skinTone?: string;
  subligaculumColor?: string;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  vx?: number;
  vz?: number;
  action?: PlayerAction;
  weaponStyle?: WeaponStyle;
  hp?: number;
  maxHp?: number;
  alive?: boolean;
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
  aimGroundPoint?: Vec3 | null;
  buildPreview?: BuildPreviewState | null;
  selectedStructureId?: string | null;
  hoveredStructureId?: string | null;
  showBuildGrid?: boolean;
  showCollisionDebug?: boolean;
}

export type WorldStateKey = keyof WorldRenderState;

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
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
  pickStructure?(raycaster: THREE.Raycaster): string | null;
  dispose(): void;
}
