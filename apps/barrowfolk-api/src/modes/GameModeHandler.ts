import type { Client } from 'colyseus';
import type {
  ArenaItemKind,
  BuildableDefinition,
  EquipmentSlot,
  GameType,
  PlacedStructureSnapshot,
  PlayerAction,
  WeaponType,
} from '@average.dev/barrowfolk-shared';
import type {
  BattleRoyaleState,
  PlayerState,
} from '../rooms/schema/BattleRoyaleState';
import type { CombatPlayer } from '../systems/combatSystem';
import type { NpcRuntimeEntity } from '../systems/npcSystem';

export interface GameModeContext {
  readonly roomId: string;
  readonly state: BattleRoyaleState;
  readonly matchStartedAt: string;
  readonly activeNpcs: Map<string, NpcRuntimeEntity>;
  spawnArenaItems(): void;
  clearProjectiles(): void;
  pushSystemMessage(text: string): void;
  recordMatch(winnerSessionId: string, winnerName: string): void;
  syncMetadata(): void;
  addPlayerWeaponToInventory(player: PlayerState, weapon: WeaponType): void;
  addPlayerSlotToInventory(player: PlayerState, slot: EquipmentSlot): void;
  toStructureSnapshotList(): PlacedStructureSnapshot[];
  buildCombatPlayerProxies(): {
    playersList: PlayerState[];
    combatPlayers: CombatPlayer[];
  };
  syncCombatPlayersToSchema(
    playersList: PlayerState[],
    combatPlayers: CombatPlayer[]
  ): void;
  syncNpcsToSchema(): void;
  clearNpcs(): void;
  nextNpcId(): string;
  triggerPlayerAction(player: PlayerState, action: PlayerAction, durationMs: number): void;
  hasMovementInput(sessionId: string): boolean;
  extendPlayerActionLock(player: PlayerState, action: PlayerAction, durationMs: number): void;
  clearPlayerActionLock(player: PlayerState): void;
  spawnGroundItem(item: {
    kind: ArenaItemKind;
    label: string;
    weapon?: WeaponType;
    slot?: EquipmentSlot;
    x: number;
    z: number;
  }): void;
}

export interface GameModeHandler {
  readonly gameType: GameType;
  readonly supportsNpcs: boolean;
  onRoomCreate(ctx: GameModeContext): void;
  onMatchStart(ctx: GameModeContext): void;
  onMatchReset(ctx: GameModeContext): void;
  onPlayerJoin?(ctx: GameModeContext, player: PlayerState): void;
  onPlayerLeave?(ctx: GameModeContext, sessionId: string): void;
  onPlayerActionInterrupt?(ctx: GameModeContext, sessionId: string): void;
  step(ctx: GameModeContext, dtSeconds: number, now: number): void;
  onPlayerMeleeMiss(
    ctx: GameModeContext,
    attacker: PlayerState,
    weapon: WeaponType
  ): void;
  onHarvestResource(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void;
  onWaveStartEarly(ctx: GameModeContext, client: Client): void;
  onSpawnPlaygroundNpc?(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void;
  onSpawnPlaygroundItem?(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void;
  onPlaygroundAction?(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void;
  canAffordStructure(
    player: PlayerState,
    definition: BuildableDefinition
  ): boolean;
  deductStructureCost(
    player: PlayerState,
    definition: BuildableDefinition
  ): void;
  refundStructureCost(
    ctx: GameModeContext,
    player: PlayerState,
    definition: BuildableDefinition
  ): void;
  checkMatchEnd(ctx: GameModeContext): void;
}
