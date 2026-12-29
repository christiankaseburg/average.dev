import type {
  GameModeId,
  MapCollisionData,
  MapDefinition,
  ServerEventName,
  ServerEventPayloads,
  SpatialBoxGrid,
  StructureSnapshot,
  Vec3,
  WorldBox,
} from '@average.dev/palisade-shared';
import type {
  NpcSchema,
  PalisadeState,
  StructureSchema,
} from '../rooms/schema/PalisadeState';

export interface SpawnStructureParams {
  structureId: string;
  x: number;
  z: number;
  rotationY?: number;
  ownerSessionId?: string;
}

export interface SpawnNpcParams {
  archetypeId: string;
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
  name?: string;
}

export interface SpawnProjectileParams {
  ownerId: string;
  definitionId: string;
  origin: Vec3;
  direction: Vec3;
  damageOverride?: number;
}

export interface GameModeContext {
  readonly state: PalisadeState;
  readonly map: MapDefinition;
  syncMapResources(): void;
  broadcastSystemMessage(text: string): void;
  broadcastEvent<K extends ServerEventName>(
    event: K,
    payload: ServerEventPayloads[K]
  ): void;
  spawnStructure(params: SpawnStructureParams): StructureSchema | null;
  damageStructure(structureId: string, damage: number, attackerId: string): boolean;
  spawnNpc(params: SpawnNpcParams): NpcSchema | null;
  removeNpc(npcId: string): void;
  spawnProjectile(params: SpawnProjectileParams): void;
  damagePlayer(
    targetSessionId: string,
    damage: number,
    attackerId: string,
    hitPos: Vec3
  ): void;
  getStructureColliders(): readonly WorldBox[];
  getSolidBoxGrid?(): SpatialBoxGrid;
  getMapCollision(): MapCollisionData;
  collectStructureSnapshots(): StructureSnapshot[];
}

/**
 * Strategy interface isolating per-mode rules (Survivor waves/AI vs Sandbox)
 * from PalisadeRoom's core networking, movement, building, and combat lifecycle.
 */
export interface GameModeHandler {
  readonly modeId: GameModeId;
  onRoomCreate(ctx: GameModeContext): void;
  onMatchStart(ctx: GameModeContext): void;
  onMatchReset(ctx: GameModeContext): void;
  step(ctx: GameModeContext, dtSeconds: number, nowMs: number): void;
  getPlayerSpawnMinRadius?(): number;
  onStructurePlaced?(ctx: GameModeContext, structure: StructureSchema): void;
  onStructureRemoved?(ctx: GameModeContext, structure: StructureSchema): void;
  onStructureInteracted?(ctx: GameModeContext, structure: StructureSchema): void;
  onEarlyStartWave?(ctx: GameModeContext, sessionId: string): void;
  onNpcKilled?(ctx: GameModeContext, npcId: string, attackerId: string): void;
}
