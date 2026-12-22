import type { Client } from 'colyseus';
import {
  EQUIPMENT_SLOT_META,
  GAME_CONSTANTS,
  NPC_REGISTRY,
  PLAYGROUND_CONSTANTS,
  SURVIVAL_MAP_CONSTANTS,
  WEAPON_DEFINITIONS,
  buildSurvivalObstacleCircles,
  isValidNpcType,
  resolveCircleVsObstacles,
  type GameType,
  type PlaygroundActionPayload,
  type SpawnPlaygroundItemPayload,
  type SpawnPlaygroundNpcPayload,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import {
  NpcState,
  ResourceNodeState,
  type PlayerState,
} from '../rooms/schema/BattleRoyaleState';
import { isValidEquipmentSlot, isValidWeaponType } from '../systems/combatSystem';
import { computeSpawnPosition } from '../systems/movementSystem';
import { createNpcEntity, stepNpcs } from '../systems/npcSystem';
import {
  generateResourceNodes,
  replenishResourceNodes,
} from '../systems/resourceSystem';
import type { GameModeContext, GameModeHandler } from './GameModeHandler';
import { HarvestSessionController } from './harvestSession';

function clampToArena(value: number, arenaSize: number, margin: number): number {
  const half = Math.max(0, arenaSize / 2 - margin);
  return Math.max(-half, Math.min(half, value));
}

export class PlaygroundMode implements GameModeHandler {
  readonly gameType: GameType = 'playground';
  readonly supportsNpcs = true;

  private readonly harvestSessions = new HarvestSessionController();
  private readonly pendingReviveAt = new Map<string, number>();

  onRoomCreate(ctx: GameModeContext): void {
    ctx.state.items.clear();
    ctx.clearNpcs();
    ctx.state.waveNumber = 0;
    ctx.state.wavePhase = 'prep';
    ctx.state.waveTimerSeconds = 0;
    ctx.state.zombiesRemaining = 0;
    this.spawnResourceNodes(ctx);
  }

  onMatchStart(ctx: GameModeContext): void {
    ctx.state.items.clear();
    ctx.clearNpcs();
    ctx.state.structures.clear();
    this.harvestSessions.clear();
    this.pendingReviveAt.clear();
    this.spawnResourceNodes(ctx);

    ctx.state.waveNumber = 0;
    ctx.state.wavePhase = 'prep';
    ctx.state.waveTimerSeconds = 0;
    ctx.state.zombiesRemaining = 0;

    ctx.state.players.forEach((player) => {
      this.grantStarterGear(ctx, player);
    });

    ctx.pushSystemMessage(
      'Playground open! Press [B] to build freely or spawn NPCs and gear. Players can drop in and out anytime.'
    );
  }

  onPlayerJoin(ctx: GameModeContext, player: PlayerState): void {
    if (ctx.state.phase !== 'playing' && ctx.state.phase !== 'countdown') {
      return;
    }
    player.isReady = true;
    player.assetsLoaded = true;
    player.isAlive = true;
    player.health = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
    player.maxHealth = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
    this.grantStarterGear(ctx, player);
    ctx.pushSystemMessage(`${player.name} dropped into the Playground.`);
  }

  onMatchReset(ctx: GameModeContext): void {
    this.harvestSessions.clear();
    this.pendingReviveAt.clear();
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
    this.processAutoRevives(ctx, now);

    if (ctx.activeNpcs.size === 0) {
      ctx.state.zombiesRemaining = 0;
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
      }
    }

    if (stepResult.playerHits.length > 0) {
      ctx.syncCombatPlayersToSchema(playersList, combatPlayers);
      for (const hit of stepResult.playerHits) {
        if (hit.eliminated) {
          this.pendingReviveAt.set(
            hit.targetSessionId,
            now + PLAYGROUND_CONSTANTS.AUTO_REVIVE_DELAY_MS
          );
          ctx.pushSystemMessage(`${hit.targetName} was knocked out — respawning shortly.`);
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

  onWaveStartEarly(): void {
    // Playground has no wave timer.
  }

  onSpawnPlaygroundNpc(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void {
    if (ctx.state.phase !== 'playing') return;
    const player = ctx.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (ctx.activeNpcs.size >= PLAYGROUND_CONSTANTS.MAX_ACTIVE_NPCS) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as Partial<SpawnPlaygroundNpcPayload>;
    if (!isValidNpcType(data.npcType)) return;
    if (
      typeof data.x !== 'number' ||
      !Number.isFinite(data.x) ||
      typeof data.z !== 'number' ||
      !Number.isFinite(data.z)
    ) {
      return;
    }

    const base = NPC_REGISTRY[data.npcType];
    const clampedX = clampToArena(data.x, ctx.state.arenaSize, 1.5);
    const clampedZ = clampToArena(data.z, ctx.state.arenaSize, 1.5);
    const obstacles = buildSurvivalObstacleCircles(
      Array.from(ctx.state.resourceNodes.values()),
      ctx.state.arenaSize === SURVIVAL_MAP_CONSTANTS.MAP_SIZE
    );
    const resolved = resolveCircleVsObstacles(
      clampedX,
      clampedZ,
      base.radius,
      obstacles
    );

    const rotationY =
      typeof data.rotationY === 'number' && Number.isFinite(data.rotationY)
        ? data.rotationY
        : Math.atan2(player.x - resolved.x, player.z - resolved.z);

    const npc = createNpcEntity(
      data.npcType,
      ctx.nextNpcId(),
      resolved.x,
      resolved.z,
      rotationY
    );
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

    let aliveNpcs = 0;
    for (const entry of ctx.activeNpcs.values()) {
      if (entry.isAlive) aliveNpcs += 1;
    }
    ctx.state.zombiesRemaining = aliveNpcs;
    ctx.pushSystemMessage(`${player.name} spawned ${npc.label}.`);
  }

  onSpawnPlaygroundItem(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void {
    if (ctx.state.phase !== 'playing') return;
    const player = ctx.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;
    if (ctx.state.items.size >= PLAYGROUND_CONSTANTS.MAX_GROUND_ITEMS) return;
    if (typeof payload !== 'object' || payload === null) return;

    const data = payload as Partial<SpawnPlaygroundItemPayload>;
    if (
      typeof data.x !== 'number' ||
      !Number.isFinite(data.x) ||
      typeof data.z !== 'number' ||
      !Number.isFinite(data.z)
    ) {
      return;
    }

    const x = Number(clampToArena(data.x, ctx.state.arenaSize, 1).toFixed(2));
    const z = Number(clampToArena(data.z, ctx.state.arenaSize, 1).toFixed(2));

    if (
      data.kind === 'weapon' &&
      isValidWeaponType(data.weapon) &&
      data.weapon !== 'unarmed'
    ) {
      const label = WEAPON_DEFINITIONS[data.weapon].label;
      ctx.spawnGroundItem({ kind: 'weapon', label, weapon: data.weapon, x, z });
      ctx.pushSystemMessage(`${player.name} spawned ${label}.`);
      return;
    }

    if (data.kind === 'armor' && isValidEquipmentSlot(data.slot)) {
      const label = EQUIPMENT_SLOT_META[data.slot].label;
      ctx.spawnGroundItem({ kind: 'armor', label, slot: data.slot, x, z });
      ctx.pushSystemMessage(`${player.name} spawned ${label}.`);
    }
  }

  onPlaygroundAction(
    ctx: GameModeContext,
    client: Client,
    payload: unknown
  ): void {
    if (ctx.state.phase !== 'playing') return;
    const player = ctx.state.players.get(client.sessionId);
    if (!player) return;
    if (typeof payload !== 'object' || payload === null) return;

    const { action } = payload as Partial<PlaygroundActionPayload>;
    switch (action) {
      case 'replenish_resources':
        replenishResourceNodes(ctx.state.resourceNodes.values());
        ctx.pushSystemMessage(`${player.name} replenished all trees and boulders.`);
        break;
      case 'heal_player':
        this.reviveOrHealPlayer(player);
        this.pendingReviveAt.delete(player.sessionId);
        ctx.pushSystemMessage(`${player.name} restored full health.`);
        break;
      case 'clear_npcs':
        ctx.clearNpcs();
        ctx.state.zombiesRemaining = 0;
        ctx.pushSystemMessage(`${player.name} cleared all test NPCs.`);
        break;
      case 'clear_items':
        ctx.state.items.clear();
        ctx.pushSystemMessage(`${player.name} cleared all ground items.`);
        break;
      default:
        break;
    }
  }

  canAffordStructure(): boolean {
    return true;
  }

  deductStructureCost(): void {
    // Sandbox building in Playground has no resource cost.
  }

  refundStructureCost(): void {
    // No refund needed for sandbox building.
  }

  checkMatchEnd(): void {
    // Playground never ends until the last player leaves.
  }

  private grantStarterGear(ctx: GameModeContext, player: PlayerState): void {
    player.inventory.clear();
    player.weapon = 'sword';
    player.resources.reset();
    ctx.addPlayerWeaponToInventory(player, 'hatchet');
    ctx.addPlayerWeaponToInventory(player, 'pickaxe');
    ctx.addPlayerWeaponToInventory(player, 'bow');
    ctx.addPlayerSlotToInventory(player, 'quiver');
  }

  private reviveOrHealPlayer(player: PlayerState): void {
    player.isAlive = true;
    player.health = player.maxHealth || GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
    player.vy = 0;
    player.action = 'idle';
  }

  private processAutoRevives(ctx: GameModeContext, now: number): void {
    ctx.state.players.forEach((player, sessionId) => {
      if (player.isAlive) {
        this.pendingReviveAt.delete(sessionId);
        return;
      }
      const scheduledAt = this.pendingReviveAt.get(sessionId);
      if (scheduledAt === undefined) {
        this.pendingReviveAt.set(
          sessionId,
          now + PLAYGROUND_CONSTANTS.AUTO_REVIVE_DELAY_MS
        );
        return;
      }
      if (now < scheduledAt) return;

      const spawn = computeSpawnPosition(0, ctx.state.arenaSize);
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      player.rotationY = spawn.rotationY;
      this.reviveOrHealPlayer(player);
      this.pendingReviveAt.delete(sessionId);
      ctx.pushSystemMessage(`${player.name} respawned in the Playground.`);
    });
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
}
