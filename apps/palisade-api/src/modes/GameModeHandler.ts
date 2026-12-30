import type {
  GameModeCapabilities,
  GameModeId,
  MapCollisionData,
  MapDefinition,
  ServerEventName,
  ServerEventPayloads,
  SpatialBoxGrid,
  SpatialCircleGrid,
  StructureSnapshot,
  Vec3,
  WorldBox,
} from '@average.dev/palisade-shared';
import type {
  GameState,
  NpcSchema,
  PlayerSchema,
  StructureSchema,
} from '../rooms/schema/GameState';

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
  readonly state: GameState;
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
  resetFighterForBout?(sessionId: string, spawn: Vec3, rotationY: number): void;
  setPlayerSpectating?(sessionId: string, spectating: boolean): void;
  clearCombatTransientState?(): void;
  getStructureColliders(): readonly WorldBox[];
  getSolidBoxGrid?(): SpatialBoxGrid;
  getStaticCircleGrid?(): SpatialCircleGrid;
  getMapCollision(): MapCollisionData;
  collectStructureSnapshots(): StructureSnapshot[];
}

/**
 * Strategy interface isolating per-mode rules (Survivor waves/AI vs Sandbox)
 * from GameRoom's core networking, movement, building, and combat lifecycle.
 */
export interface GameModeHandler {
  readonly modeId: GameModeId;
  readonly capabilities: GameModeCapabilities;
  onRoomCreate(ctx: GameModeContext): void;
  onMatchStart(ctx: GameModeContext): void;
  onMatchReset(ctx: GameModeContext): void;
  onMatchEnd?(ctx: GameModeContext): void;
  step(ctx: GameModeContext, dtSeconds: number, nowMs: number): void;
  getPlayerSpawnMinRadius?(): number;
  getPlayerSpawnPosition?(ctx: GameModeContext, joinOrder: number): Vec3;
  onPlayerJoin?(ctx: GameModeContext, player: PlayerSchema): void;
  onPlayerLeave?(ctx: GameModeContext, sessionId: string): void;
  onArenaReady?(ctx: GameModeContext): void;
  onPlayerReadyInMatch?(ctx: GameModeContext, player: PlayerSchema): void;
  canPlayerMove?(ctx: GameModeContext, sessionId: string): boolean;
  canPlayerAttack?(ctx: GameModeContext, sessionId: string): boolean;
  onPlayerEliminated?(
    ctx: GameModeContext,
    victimSessionId: string,
    attackerId: string
  ): void;
  onStructurePlaced?(ctx: GameModeContext, structure: StructureSchema): void;
  onStructureRemoved?(ctx: GameModeContext, structure: StructureSchema): void;
  onStructureInteracted?(ctx: GameModeContext, structure: StructureSchema): void;
  onEarlyStartWave?(ctx: GameModeContext, sessionId: string): void;
  onNpcKilled?(ctx: GameModeContext, npcId: string, attackerId: string): void;
}
