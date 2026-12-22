import type { Client } from 'colyseus';
import {
  GAME_CONSTANTS,
  SURVIVAL_MAP_CONSTANTS,
  ZOMBIE_DEFENSE_CONSTANTS,
  buildSurvivalObstacleCircles,
  canAffordBuildable,
  computeRefundResources,
  type BuildableDefinition,
  type GameType,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import {
  NpcState,
  ResourceNodeState,
  type PlayerState,
} from '../rooms/schema/BattleRoyaleState';
import { computeSpawnPosition } from '../systems/movementSystem';
import { spawnWaveNpcs, stepNpcs } from '../systems/npcSystem';
import {
  generateResourceNodes,
  replenishResourceNodes,
} from '../systems/resourceSystem';
import type { GameModeContext, GameModeHandler } from './GameModeHandler';
import { HarvestSessionController } from './harvestSession';

export class ZombieDefenseMode implements GameModeHandler {
  readonly gameType: GameType = 'zombie_defense';
  readonly supportsNpcs = true;

  private prepRemainingMs = 0;
  private readonly harvestSessions = new HarvestSessionController();

  onRoomCreate(ctx: GameModeContext): void {
    ctx.state.items.clear();
    ctx.clearNpcs();
    ctx.state.waveNumber = 1;
    ctx.state.wavePhase = 'prep';
    ctx.state.waveTimerSeconds = ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS;
    ctx.state.zombiesRemaining = 0;
    this.prepRemainingMs = ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS * 1000;
    this.spawnResourceNodes(ctx);
  }

  onMatchStart(ctx: GameModeContext): void {
    ctx.state.items.clear();
    ctx.clearNpcs();
    ctx.state.structures.clear();
    this.harvestSessions.clear();
    this.spawnResourceNodes(ctx);

    ctx.state.waveNumber = 1;
    ctx.state.wavePhase = 'prep';
    this.prepRemainingMs = ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS * 1000;
    ctx.state.waveTimerSeconds = ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS;
    ctx.state.zombiesRemaining = 0;

    ctx.state.players.forEach((player) => {
      player.inventory.clear();
      player.weapon = 'sword';
      player.resources.reset();
      ctx.addPlayerWeaponToInventory(player, 'hatchet');
      ctx.addPlayerWeaponToInventory(player, 'pickaxe');
      ctx.addPlayerWeaponToInventory(player, 'bow');
      ctx.addPlayerSlotToInventory(player, 'quiver');
    });

    ctx.pushSystemMessage(
      `Day 1 begins! Gather wood and stone and fortify before the horde arrives (${ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS}s).`
    );
  }

  onMatchReset(ctx: GameModeContext): void {
    this.harvestSessions.clear();
    this.onRoomCreate(ctx);
    ctx.state.players.forEach((player) => {
      player.resources.reset();
    });
  }

  onPlayerLeave(ctx: GameModeContext, sessionId: string): void {
    this.harvestSessions.stopSession(ctx, sessionId, true);
  }

  onPlayerActionInterrupt(ctx: GameModeContext, sessionId: string): void {
    this.harvestSessions.stopSession(ctx, sessionId, true);
  }

  step(ctx: GameModeContext, dtSeconds: number, now: number): void {
    if (ctx.state.phase !== 'playing') return;

    this.harvestSessions.step(ctx, now);

    if (ctx.state.wavePhase === 'prep') {
      this.prepRemainingMs -= dtSeconds * 1000;
      const nextSeconds = Math.max(0, Math.ceil(this.prepRemainingMs / 1000));
      if (nextSeconds !== ctx.state.waveTimerSeconds) {
        ctx.state.waveTimerSeconds = nextSeconds;
      }
      if (this.prepRemainingMs <= 0) {
        this.startCombatWave(ctx);
      }
      return;
    }

    const npcList = Array.from(ctx.activeNpcs.values());
    const structures = ctx.toStructureSnapshotList();
    const obstacles = buildSurvivalObstacleCircles(
      Array.from(ctx.state.resourceNodes.values()),
      ctx.state.arenaSize === SURVIVAL_MAP_CONSTANTS.MAP_SIZE
    );
    const { playersList, combatPlayers } = ctx.buildCombatPlayerProxies();

    const stepResult = stepNpcs({
      npcs: npcList,
      players: combatPlayers,
      structures,
      obstacles,
      dtSeconds,
      now,
      arenaSize: ctx.state.arenaSize,
    });

    for (const dmg of stepResult.damagedStructures) {
      const schemaStruct = ctx.state.structures.get(dmg.id);
      if (schemaStruct) {
        schemaStruct.health = dmg.health;
      }
    }
    for (const destroyedId of stepResult.destroyedStructureIds) {
      if (ctx.state.structures.has(destroyedId)) {
        ctx.state.structures.delete(destroyedId);
        ctx.pushSystemMessage('A barricade was destroyed by the horde!');
      }
    }

    if (stepResult.playerHits.length > 0) {
      ctx.syncCombatPlayersToSchema(playersList, combatPlayers);
      for (const hit of stepResult.playerHits) {
        if (hit.eliminated) {
          ctx.pushSystemMessage(`${hit.targetName} was overrun by zombies!`);
        }
      }
    }

    for (const expiredId of stepResult.expiredIds) {
      ctx.activeNpcs.delete(expiredId);
      ctx.state.npcs.delete(expiredId);
    }

    ctx.syncNpcsToSchema();

    let aliveNpcs = 0;
    for (const npc of ctx.activeNpcs.values()) {
      if (npc.isAlive) aliveNpcs += 1;
    }
    ctx.state.zombiesRemaining = aliveNpcs;

    this.checkMatchEnd(ctx);
    if (ctx.state.phase !== 'playing') return;

    if (aliveNpcs === 0) {
      this.advanceToNextDay(ctx);
    }
  }

  onPlayerMeleeMiss(
    ctx: GameModeContext,
    attacker: PlayerState,
    weapon: WeaponType
  ): void {
    this.harvestSessions.tryMeleeHarvest(ctx, attacker, weapon, Date.now());
  }

  onHarvestResource(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void {
    this.harvestSessions.handleHarvestMessage(ctx, client, payload, Date.now());
  }

  onWaveStartEarly(ctx: GameModeContext, client: Client): void {
    if (ctx.state.phase !== 'playing') return;
    if (client.sessionId !== ctx.state.hostSessionId) return;
    if (ctx.state.wavePhase !== 'prep') return;

    ctx.pushSystemMessage(`Host started Day ${ctx.state.waveNumber} wave early!`);
    this.startCombatWave(ctx);
  }

  canAffordStructure(
    player: PlayerState,
    definition: BuildableDefinition
  ): boolean {
    return canAffordBuildable(definition, {
      wood: player.resources.wood,
      stone: player.resources.stone,
    });
  }

  deductStructureCost(
    player: PlayerState,
    definition: BuildableDefinition
  ): void {
    const cost = definition.cost;
    if (!cost) return;
    player.resources.wood = Math.max(0, player.resources.wood - (cost.wood ?? 0));
    player.resources.stone = Math.max(0, player.resources.stone - (cost.stone ?? 0));
  }

  refundStructureCost(
    ctx: GameModeContext,
    player: PlayerState,
    definition: BuildableDefinition
  ): void {
    const ratio =
      ctx.state.wavePhase === 'prep'
        ? ZOMBIE_DEFENSE_CONSTANTS.PREP_REFUND_RATIO
        : ZOMBIE_DEFENSE_CONSTANTS.COMBAT_REFUND_RATIO;
    const refund = computeRefundResources(definition, ratio);
    player.resources.wood += refund.wood ?? 0;
    player.resources.stone += refund.stone ?? 0;
  }

  checkMatchEnd(ctx: GameModeContext): void {
    if (ctx.state.phase !== 'playing') return;
    if (ctx.state.players.size === 0) return;

    let anyAlive = false;
    ctx.state.players.forEach((p) => {
      if (p.isAlive) anyAlive = true;
    });
    if (anyAlive) return;

    ctx.state.phase = 'ended';
    ctx.state.winnerSessionId = '';
    const dayReached = Math.max(1, ctx.state.waveNumber);
    ctx.pushSystemMessage(
      `All defenders fell on Day ${dayReached}. Game Over!`
    );
    ctx.recordMatch('zombie_defense_defeat', `Survived Day ${dayReached}`);
    ctx.syncMetadata();
  }

  private spawnResourceNodes(ctx: GameModeContext): void {
    ctx.state.resourceNodes.clear();
    const nodes = generateResourceNodes(ctx.state.arenaSize);
    for (const node of nodes) {
      const schemaNode = new ResourceNodeState();
      schemaNode.id = node.id;
      schemaNode.resourceType = node.resourceType;
      schemaNode.label = node.label;
      schemaNode.x = node.x;
      schemaNode.z = node.z;
      schemaNode.remaining = node.remaining;
      schemaNode.maxAmount = node.maxAmount;
      ctx.state.resourceNodes.set(node.id, schemaNode);
    }
  }

  private startCombatWave(ctx: GameModeContext): void {
    this.prepRemainingMs = 0;
    ctx.state.wavePhase = 'combat';
    ctx.state.waveTimerSeconds = 0;
    ctx.clearNpcs();

    const day = Math.max(1, ctx.state.waveNumber);
    const spawned = spawnWaveNpcs(
      day,
      ctx.state.arenaSize,
      Math.max(1, ctx.state.players.size),
      () => ctx.nextNpcId()
    );

    for (const npc of spawned) {
      ctx.activeNpcs.set(npc.id, npc);
      const schemaNpc = new NpcState();
      schemaNpc.id = npc.id;
      schemaNpc.npcType = npc.npcType;
      schemaNpc.label = npc.label;
      schemaNpc.x = npc.x;
      schemaNpc.y = npc.y;
      schemaNpc.z = npc.z;
      schemaNpc.rotationY = npc.rotationY;
      schemaNpc.health = npc.health;
      schemaNpc.maxHealth = npc.maxHealth;
      schemaNpc.isAlive = npc.isAlive;
      schemaNpc.action = npc.action;
      schemaNpc.attackSeq = npc.attackSeq;
      schemaNpc.targetKind = npc.targetKind;
      ctx.state.npcs.set(npc.id, schemaNpc);
    }

    ctx.state.zombiesRemaining = spawned.length;
    ctx.pushSystemMessage(
      `Day ${day} Wave started! ${spawned.length} zombies approaching!`
    );
  }

  private advanceToNextDay(ctx: GameModeContext): void {
    ctx.clearNpcs();
    ctx.state.waveNumber += 1;
    ctx.state.wavePhase = 'prep';
    this.prepRemainingMs = ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS * 1000;
    ctx.state.waveTimerSeconds = ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS;
    ctx.state.zombiesRemaining = 0;

    replenishResourceNodes(ctx.state.resourceNodes.values());

    let reviveIdx = 0;
    ctx.state.players.forEach((player) => {
      if (!player.isAlive) {
        const spawn = computeSpawnPosition(reviveIdx, ctx.state.arenaSize);
        reviveIdx += 1;
        player.isAlive = true;
        player.health = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
        player.maxHealth = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
        player.x = spawn.x;
        player.y = spawn.y;
        player.z = spawn.z;
        player.vy = 0;
        player.action = 'idle';
        ctx.pushSystemMessage(`${player.name} revived for Day ${ctx.state.waveNumber}.`);
      }
    });

    ctx.pushSystemMessage(
      `Wave cleared! Day ${ctx.state.waveNumber} prep phase started (${ZOMBIE_DEFENSE_CONSTANTS.PREP_DURATION_SECONDS}s).`
    );
  }
}
