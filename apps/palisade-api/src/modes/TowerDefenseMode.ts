import {
  PLAYER_COLLISION_RADIUS,
  SERVER_EVENTS,
  TD_INITIAL_PREP_SECONDS,
  TD_STARTING_GOLD,
  buildDualPassFlowField,
  computeStructureSellRefund,
  findEarliestBoxHitInGrid,
  getGameModeCapabilities,
  getNpcArchetype,
  getProjectileDefinition,
  getStructureDefinition,
  getTowerDefenseWaveDefinition,
  getUpgradeDefinition,
  normalizeYaw,
  snapWorldToGrid,
  stepSweptCircleMovement,
  type BuildRejectionReason,
  type CircleCollider2D,
  type FlowFieldResult,
  type GridCellRange,
  type MapSectorDefinition,
  type NpcArchetypeDefinition,
  type SpatialBoxGrid,
  type SpatialCircleGrid,
  type StructurePlacementInput,
  type StructureSnapshot,
  type Vec3,
  type WeaponStyle,
  type WorldBox,
} from '@average.dev/palisade-shared';
import { logger } from '../observability';
import {
  TowerDefensePlayerSchema,
  type NpcSchema,
  type PlayerSchema,
  type StructureSchema,
} from '../rooms/schema/GameState';
import type { GameModeContext, GameModeHandler } from './GameModeHandler';

interface SectorRuntime {
  readonly sector: MapSectorDefinition;
  ownerSessionId: string;
  citadelStructureId: string | null;
  spawnQueue: Array<{ archetypeId: string; delaySeconds: number }>;
  spawnTimerSeconds: number;
  flowField: FlowFieldResult | null;
  flowDirty: boolean;
  flowRebuildCooldown: number;
  eliminated: boolean;
}

interface PendingNpcHit {
  remainingSeconds: number;
  targetKind: 'player' | 'structure';
  targetId: string;
  damage: number;
}

interface PendingNpcSpecial {
  remainingWindupSeconds: number;
  centerX: number;
  centerZ: number;
  aimYaw: number;
  radiusMeters: number;
  damage: number;
  structureDamageMultiplier: number;
  sweepArcCos?: number;
}

interface PendingTowerShot {
  remainingSeconds: number;
  targetNpcId: string;
  projectileId: string;
  muzzleHeight: number;
  muzzleExitRadius: number;
  damageOverride: number;
  fallbackPos: Vec3;
}

interface TdNpcRuntime {
  sectorIndex: number;
  damageMultiplier: number;
  bountyMultiplier: number;
  attackCooldown: number;
  specialCooldown: number;
  auraCooldown: number;
  hazardCooldown: number;
  hasteSeconds: number;
  hasteMultiplier: number;
  deathTimer: number;
  towerStructureId: string | null;
  pendingHit: PendingNpcHit | null;
  pendingSpecial: PendingNpcSpecial | null;
  pendingShot: PendingTowerShot | null;
}

interface HazardZone {
  readonly id: string;
  readonly sectorIndex: number;
  readonly ownerNpcId: string;
  readonly effectId: string;
  readonly x: number;
  readonly z: number;
  readonly radiusMeters: number;
  readonly damagePerSecond: number;
  remainingSeconds: number;
  tickAccumSeconds: number;
}

interface TurretRuntime {
  cooldownSeconds: number;
  pendingShot: PendingTowerShot | null;
}

interface MutableCircle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

const DEATH_CORPSE_DURATION_SECONDS = 2.0;
const MAX_ACTIVE_NPCS_PER_SECTOR = 16;
const YAW_DEADBAND_RAD = 0.03;
// Tower Defense keeps NPCs focused on the maze/Citadel unless players stand ~1-3 tiles away.
const TD_PLAYER_MELEE_AGGRO_RADIUS = 2.0;
const TD_PLAYER_RANGED_AGGRO_RADIUS = 3.0;
const TD_PLAYER_SPECIAL_AGGRO_RADIUS = 2.6;

function mapZoneToGridRange(
  zone: MapSectorDefinition['playableBounds'],
  mapSize: number
): GridCellRange {
  const half = Math.floor(mapSize / 2);
  return {
    minX: Math.max(-half, Math.floor(zone.minX)),
    maxX: Math.min(half, Math.ceil(zone.maxX)),
    minZ: Math.max(-half, Math.floor(zone.minZ)),
    maxZ: Math.min(half, Math.ceil(zone.maxZ)),
  };
}

function isInsideZone(
  x: number,
  z: number,
  zone: MapSectorDefinition['buildBounds']
): boolean {
  return x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ;
}

function distanceToAabb2D(
  x: number,
  z: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): number {
  const closestX = x < minX ? minX : x > maxX ? maxX : x;
  const closestZ = z < minZ ? minZ : z > maxZ ? maxZ : z;
  return Math.hypot(x - closestX, z - closestZ);
}

function distanceToStructureAabb(
  x: number,
  z: number,
  s: StructureSnapshot
): number {
  const def = getStructureDefinition(s.structureId);
  const halfW = (def?.gridFootprint.widthCells ?? 1) * 0.5;
  const halfD = (def?.gridFootprint.depthCells ?? 1) * 0.5;
  const quarter = Math.round(Math.abs(s.rotationY) / (Math.PI / 2)) % 2;
  const ex = quarter === 1 ? halfD : halfW;
  const ez = quarter === 1 ? halfW : halfD;
  return distanceToAabb2D(x, z, s.x - ex, s.x + ex, s.z - ez, s.z + ez);
}

function setNpcYaw(npc: NpcSchema, nextYaw: number): void {
  if (Math.abs(normalizeYaw(nextYaw - npc.rotationY)) > YAW_DEADBAND_RAD) {
    npc.rotationY = nextYaw;
  }
}

/**
 * Authoritative up-to-4-player symmetrical Tower Defense mode handler.
 * Each player defends an isolated quadrant with their own Citadel, gold purse,
 * dual-pass maze/breach flow field, identical wave spawns, 3-tier upgrades,
 * turret attacks, and special NPC traits.
 */
export class TowerDefenseMode implements GameModeHandler {
  readonly modeId = 'tower_defense' as const;
  readonly capabilities = getGameModeCapabilities(this.modeId);

  private readonly sectors = new Map<number, SectorRuntime>();
  private readonly sessionToSector = new Map<string, number>();
  private readonly npcRuntime = new Map<string, TdNpcRuntime>();
  private readonly towerToArcher = new Map<string, string>();
  private readonly turretRuntime = new Map<string, TurretRuntime>();
  private readonly hazards: HazardZone[] = [];
  private nextHazardSeq = 0;

  private phaseTimerSeconds = 0;
  private matchElapsedSeconds = 0;
  private initialPlayerCount = 0;
  private currentWaveHpMultiplier = 1;
  private currentWaveDamageMultiplier = 1;
  private currentWaveBountyMultiplier = 1;
  private readonly actorCollidersBuf: MutableCircle[] = [];
  private readonly colliderIndexBuf = new Map<string, number>();

  onRoomCreate(ctx: GameModeContext): void {
    ctx.syncMapResources();
    this.clearRuntime();
    this.resetSchema(ctx);
  }

  onMatchStart(ctx: GameModeContext): void {
    this.initializeMatch(ctx);
  }

  onMatchReset(ctx: GameModeContext): void {
    this.initializeMatch(ctx);
  }

  onMatchEnd(ctx: GameModeContext): void {
    this.clearRuntime();
    this.resetSchema(ctx);
  }

  getPlayerSpawnPosition(ctx: GameModeContext, joinOrder: number): Vec3 {
    const sectors = ctx.map.sectors;
    if (!sectors || sectors.length === 0) {
      return { x: 0, y: 0.5, z: 0 };
    }
    const sec = sectors[joinOrder % sectors.length];
    return { x: sec.playerSpawn.x, y: 0.5, z: sec.playerSpawn.z };
  }

  onArenaReady(ctx: GameModeContext): void {
    ctx.state.players.forEach((player, sessionId) => {
      const idx = this.sessionToSector.get(sessionId);
      if (idx === undefined) {
        return;
      }
      const sec = this.sectors.get(idx);
      if (!sec) {
        return;
      }
      player.color = sec.sector.defaultColorHex;
      player.x = sec.sector.playerSpawn.x;
      player.y = 0.5;
      player.z = sec.sector.playerSpawn.z;
      player.vx = 0;
      player.vz = 0;
      player.rotationY = Math.atan2(
        sec.sector.spawnGatewayPos.x - sec.sector.playerSpawn.x,
        sec.sector.spawnGatewayPos.z - sec.sector.playerSpawn.z
      );
      const tdPlayer = ctx.state.towerDefense.players.get(sessionId);
      if (tdPlayer) {
        tdPlayer.color = sec.sector.defaultColorHex;
      }
    });
  }

  onPlayerLeave(ctx: GameModeContext, sessionId: string): void {
    if (ctx.state.phase !== 'playing') {
      return;
    }
    const tdPlayer = ctx.state.towerDefense.players.get(sessionId);
    if (tdPlayer && !tdPlayer.eliminated) {
      this.eliminateSector(ctx, sessionId, 'player_died');
    }
  }

  getPlayerSectorIndex(_ctx: GameModeContext, sessionId: string): number {
    return this.sessionToSector.get(sessionId) ?? -1;
  }

  validateStructurePlacements(
    ctx: GameModeContext,
    sessionId: string,
    placements: readonly StructurePlacementInput[]
  ): {
    accepted: StructurePlacementInput[];
    rejectedReason?: BuildRejectionReason;
    rejectedMessage?: string;
  } {
    const tdPlayer = ctx.state.towerDefense.players.get(sessionId);
    const sectorIdx = this.sessionToSector.get(sessionId);
    const sec = sectorIdx !== undefined ? this.sectors.get(sectorIdx) : undefined;
    if (!tdPlayer || tdPlayer.eliminated || !sec) {
      return {
        accepted: [],
        rejectedReason: 'disallowed_structure',
        rejectedMessage: 'You cannot build while eliminated.',
      };
    }

    const accepted: StructurePlacementInput[] = [];
    let runningCost = 0;
    let lastRejection: { reason: BuildRejectionReason; message: string } | null = null;

    for (const p of placements) {
      const def = getStructureDefinition(p.structureId);
      if (!def || def.buildableByPlayer === false) {
        lastRejection = {
          reason: 'disallowed_structure',
          message: 'That structure cannot be built here.',
        };
        continue;
      }
      if (!isInsideZone(p.x, p.z, sec.sector.buildBounds)) {
        lastRejection = {
          reason: 'outside_sector',
          message: 'Build strictly inside your own sector.',
        };
        continue;
      }
      const cost = def.goldCost ?? 0;
      if (runningCost + cost > tdPlayer.gold) {
        lastRejection = {
          reason: 'insufficient_gold',
          message: `Need ${cost}g to place ${def.name}.`,
        };
        continue;
      }
      runningCost += cost;
      accepted.push(p);
    }

    if (accepted.length === 0 && lastRejection) {
      return {
        accepted: [],
        rejectedReason: lastRejection.reason,
        rejectedMessage: lastRejection.message,
      };
    }
    return { accepted };
  }

  onStructuresPurchased(
    ctx: GameModeContext,
    sessionId: string,
    structures: readonly StructureSchema[]
  ): void {
    const tdPlayer = ctx.state.towerDefense.players.get(sessionId);
    if (!tdPlayer) {
      return;
    }
    let totalCost = 0;
    for (const s of structures) {
      const def = getStructureDefinition(s.structureId);
      totalCost += def?.goldCost ?? 0;
      tdPlayer.structuresBuilt += 1;
      this.attachDefenseComponent(ctx, s);
      this.markSectorFlowDirty(s.sectorIndex);
    }
    tdPlayer.gold = Math.max(0, tdPlayer.gold - totalCost);
  }

  handleUpgradeStructures(
    ctx: GameModeContext,
    sessionId: string,
    structureIds: readonly string[]
  ): {
    upgradedIds: string[];
    rejectedReason?: BuildRejectionReason;
    rejectedMessage?: string;
  } {
    const tdPlayer = ctx.state.towerDefense.players.get(sessionId);
    if (!tdPlayer || tdPlayer.eliminated) {
      return {
        upgradedIds: [],
        rejectedReason: 'disallowed_structure',
        rejectedMessage: 'You cannot upgrade while eliminated.',
      };
    }

    const upgradedIds: string[] = [];
    let lastRejection: { reason: BuildRejectionReason; message: string } | null = null;

    for (const id of structureIds) {
      const struct = ctx.state.structures.get(id);
      if (!struct) {
        lastRejection = { reason: 'not_found', message: 'Structure not found.' };
        continue;
      }
      if (struct.ownerSessionId !== sessionId) {
        lastRejection = {
          reason: 'not_owner',
          message: 'Only the owner can upgrade this structure.',
        };
        continue;
      }
      const curDef = getStructureDefinition(struct.structureId);
      const nextDef = getUpgradeDefinition(struct.structureId);
      if (!curDef || !nextDef) {
        lastRejection = {
          reason: 'max_tier',
          message: 'Structure is already at max tier.',
        };
        continue;
      }
      const cost = curDef.upgradeGoldCost ?? 0;
      if (tdPlayer.gold < cost) {
        lastRejection = {
          reason: 'insufficient_gold',
          message: `Need ${cost}g to upgrade to ${nextDef.name}.`,
        };
        continue;
      }

      const prevTypeId = struct.structureId;
      tdPlayer.gold -= cost;
      this.detachDefenseComponent(ctx, struct.id);
      struct.structureId = nextDef.id;
      struct.maxHp = nextDef.maxHp;
      struct.hp = nextDef.maxHp;
      if (nextDef.interaction?.defaultState && !struct.interactionState) {
        struct.interactionState = nextDef.interaction.defaultState;
      }
      this.attachDefenseComponent(ctx, struct);
      this.markSectorFlowDirty(struct.sectorIndex);
      upgradedIds.push(struct.id);

      ctx.broadcastEvent(SERVER_EVENTS.STRUCTURE_UPGRADED, {
        structureId: struct.id,
        previousTypeId: prevTypeId,
        nextTypeId: nextDef.id,
        x: struct.x,
        y: 0,
        z: struct.z,
        ownerSessionId: sessionId,
      });
    }

    if (upgradedIds.length === 0 && lastRejection) {
      return {
        upgradedIds: [],
        rejectedReason: lastRejection.reason,
        rejectedMessage: lastRejection.message,
      };
    }
    return { upgradedIds };
  }

  onStructuresBatchRemoved(
    ctx: GameModeContext,
    sessionId: string,
    structures: readonly StructureSchema[]
  ): number {
    const tdPlayer = ctx.state.towerDefense.players.get(sessionId);
    const isPrep =
      ctx.state.towerDefense.wavePhase === 'prep' ||
      ctx.state.towerDefense.wavePhase === 'intermission';
    let refund = 0;
    for (const s of structures) {
      const def = getStructureDefinition(s.structureId);
      if (def) {
        refund += computeStructureSellRefund(def, isPrep);
      }
      this.detachDefenseComponent(ctx, s.id);
      this.markSectorFlowDirty(s.sectorIndex);
    }
    if (tdPlayer && refund > 0) {
      tdPlayer.gold += refund;
      tdPlayer.totalGoldEarned += refund;
    }
    return refund;
  }

  onStructurePlaced(ctx: GameModeContext, structure: StructureSchema): void {
    // Structures placed directly via spawnStructure (e.g. Citadel) trigger flow dirty here.
    if (structure.ownerSessionId === 'system') {
      this.markSectorFlowDirty(structure.sectorIndex);
    } else {
      // Player-placed structures attach turret/archer inside onStructuresPurchased
      void ctx;
    }
  }

  onStructureRemoved(ctx: GameModeContext, structure: StructureSchema): void {
    this.detachDefenseComponent(ctx, structure.id);
    this.markSectorFlowDirty(structure.sectorIndex);
    if (getStructureDefinition(structure.structureId)?.isCenterBase) {
      const tdPlayer = ctx.state.towerDefense.players.get(structure.ownerSessionId);
      if (tdPlayer) {
        tdPlayer.baseHp = 0;
      }
      this.eliminateSector(ctx, structure.ownerSessionId, 'base_destroyed');
    }
  }

  onStructureInteracted(_ctx: GameModeContext, structure: StructureSchema): void {
    this.markSectorFlowDirty(structure.sectorIndex);
  }

  onEarlyStartWave(ctx: GameModeContext, sessionId: string): void {
    if (sessionId !== ctx.state.hostSessionId) {
      return;
    }
    const phase = ctx.state.towerDefense.wavePhase;
    if (phase !== 'prep' && phase !== 'intermission') {
      return;
    }
    this.beginActiveWave(ctx, Math.max(1, ctx.state.towerDefense.waveNumber));
  }

  onPlayerEliminated(
    ctx: GameModeContext,
    victimSessionId: string,
    _attackerId: string
  ): void {
    this.eliminateSector(ctx, victimSessionId, 'player_died');
  }

  modifyIncomingNpcDamage(
    ctx: GameModeContext,
    npc: NpcSchema,
    attackerId: string,
    rawDamage: number,
    context: {
      isProjectile: boolean;
      projectileDefinitionId?: string;
      weaponStyle?: WeaponStyle;
      attackerPos?: Vec3;
    }
  ): { damage: number; blocked: boolean } {
    const arch = getNpcArchetype(npc.archetypeId);
    const traits = arch?.combatTraits;
    if (!traits || !context.attackerPos) {
      return { damage: rawDamage, blocked: false };
    }

    const toAttackerX = context.attackerPos.x - npc.x;
    const toAttackerZ = context.attackerPos.z - npc.z;
    const len = Math.hypot(toAttackerX, toAttackerZ);
    if (len < 0.01) {
      return { damage: rawDamage, blocked: false };
    }
    const fwdX = Math.sin(npc.rotationY);
    const fwdZ = Math.cos(npc.rotationY);
    const dot = (fwdX * toAttackerX + fwdZ * toAttackerZ) / len;
    const arcCos = traits.frontalBlockArcCos ?? 0.45;
    if (dot < arcCos) {
      return { damage: rawDamage, blocked: false };
    }

    if (context.isProjectile && traits.frontalProjectileBlockRatio) {
      const attackerStruct = ctx.state.structures.get(attackerId);
      const structDef = attackerStruct
        ? getStructureDefinition(attackerStruct.structureId)
        : undefined;
      const pierce = structDef?.turret?.armorPierceRatio ?? 0;
      const effectiveBlock = Math.max(
        0,
        traits.frontalProjectileBlockRatio * (1 - pierce)
      );
      return {
        damage: rawDamage * (1 - effectiveBlock),
        blocked: effectiveBlock > 0.15,
      };
    }

    if (!context.isProjectile && traits.frontalLightMeleeBlockRatio) {
      return {
        damage: rawDamage * (1 - traits.frontalLightMeleeBlockRatio),
        blocked: true,
      };
    }

    return { damage: rawDamage, blocked: false };
  }

  onHostileProjectileImpact(
    ctx: GameModeContext,
    ownerId: string,
    definitionId: string,
    hitPos: Vec3
  ): void {
    const isFire = definitionId === 'firebomb_flask';
    const isPoison = definitionId === 'poison_flask';
    if (!isFire && !isPoison) {
      return;
    }
    const ownerNpc = ctx.state.npcs.get(ownerId);
    const sectorIndex = ownerNpc?.sectorIndex ?? this.findSectorForPoint(hitPos.x, hitPos.z);
    if (sectorIndex < 0) {
      return;
    }
    this.nextHazardSeq += 1;
    const zoneId = `hz_${this.nextHazardSeq}`;
    const effectId = isFire ? 'firebomb_pool' : 'poison_pool';
    const zone: HazardZone = {
      id: zoneId,
      sectorIndex,
      ownerNpcId: ownerId,
      effectId,
      x: hitPos.x,
      z: hitPos.z,
      radiusMeters: isFire ? 2.4 : 2.7,
      damagePerSecond: isFire ? 14 : 9,
      remainingSeconds: isFire ? 4.5 : 5.5,
      tickAccumSeconds: 0.35,
    };
    this.hazards.push(zone);
    ctx.broadcastEvent(SERVER_EVENTS.NPC_HAZARD_ZONE, {
      zoneId,
      effectId,
      x: zone.x,
      y: 0.05,
      z: zone.z,
      radiusMeters: zone.radiusMeters,
      durationSeconds: zone.remainingSeconds,
    });
  }

  onNpcKilled(ctx: GameModeContext, npcId: string, _attackerId: string): void {
    const npc = ctx.state.npcs.get(npcId);
    const rt = this.npcRuntime.get(npcId);
    if (!npc || !rt) {
      return;
    }
    const sec = this.sectors.get(rt.sectorIndex);
    if (!sec || sec.eliminated) {
      return;
    }
    const tdPlayer = ctx.state.towerDefense.players.get(sec.ownerSessionId);
    if (!tdPlayer) {
      return;
    }
    const arch = getNpcArchetype(npc.archetypeId);
    const bounty = Math.max(
      1,
      Math.round((arch?.goldBounty ?? 10) * rt.bountyMultiplier)
    );
    tdPlayer.gold += bounty;
    tdPlayer.totalGoldEarned += bounty;
    tdPlayer.kills += 1;
  }

  step(ctx: GameModeContext, dtSeconds: number, _nowMs: number): void {
    const td = ctx.state.towerDefense;
    if (td.wavePhase === 'victory' || td.wavePhase === 'defeat') {
      return;
    }
    this.matchElapsedSeconds += dtSeconds;
    const roundedElapsed = Math.floor(this.matchElapsedSeconds);
    if (td.matchElapsedSeconds !== roundedElapsed) {
      td.matchElapsedSeconds = roundedElapsed;
    }

    // Hard-clamp alive players inside their assigned sector so nobody can cross lanes
    this.sectors.forEach((sec) => {
      if (sec.eliminated) {
        return;
      }
      const p = ctx.state.players.get(sec.ownerSessionId);
      if (!p || !p.alive || p.spectating) {
        return;
      }
      const b = sec.sector.playableBounds;
      const minX = b.minX + PLAYER_COLLISION_RADIUS;
      const maxX = b.maxX - PLAYER_COLLISION_RADIUS;
      const minZ = b.minZ + PLAYER_COLLISION_RADIUS;
      const maxZ = b.maxZ - PLAYER_COLLISION_RADIUS;
      if (p.x < minX) {
        p.x = minX;
        p.vx = Math.max(0, p.vx);
      } else if (p.x > maxX) {
        p.x = maxX;
        p.vx = Math.min(0, p.vx);
      }
      if (p.z < minZ) {
        p.z = minZ;
        p.vz = Math.max(0, p.vz);
      } else if (p.z > maxZ) {
        p.z = maxZ;
        p.vz = Math.min(0, p.vz);
      }
    });

    // Sync citadel HP onto TD player telemetry
    this.sectors.forEach((sec) => {
      const tdPlayer = td.players.get(sec.ownerSessionId);
      if (!tdPlayer || sec.eliminated) {
        return;
      }
      if (sec.citadelStructureId) {
        const citadel = ctx.state.structures.get(sec.citadelStructureId);
        tdPlayer.baseHp = citadel ? citadel.hp : 0;
      }
    });

    if (td.wavePhase === 'prep' || td.wavePhase === 'intermission') {
      td.spawnGateOpen = false;
      this.setTimer(ctx, Math.max(0, this.phaseTimerSeconds - dtSeconds));
      this.stepHazards(ctx, dtSeconds);
      this.stepTurrets(ctx, dtSeconds);
      this.stepDefenders(ctx, dtSeconds);
      if (this.phaseTimerSeconds <= 0) {
        this.beginActiveWave(ctx, Math.max(1, td.waveNumber));
      }
      return;
    }

    if (td.wavePhase === 'active') {
      td.spawnGateOpen = true;
      this.stepSpawns(ctx, dtSeconds);
      this.stepFlowFields(ctx, dtSeconds);
      this.stepHostiles(ctx, dtSeconds);
      this.stepDefenders(ctx, dtSeconds);
      this.stepTurrets(ctx, dtSeconds);
      this.stepHazards(ctx, dtSeconds);

      const remaining = this.countRemainingEnemies(ctx);
      td.enemiesRemaining = remaining;

      if (remaining === 0) {
        const nextWaveNum = td.waveNumber + 1;
        const nextWave = getTowerDefenseWaveDefinition(nextWaveNum);
        td.waveNumber = nextWaveNum;
        td.wavePhase = 'intermission';
        td.spawnGateOpen = false;
        this.setTimer(ctx, nextWave.prepSeconds);
        ctx.broadcastSystemMessage(
          `Wave cleared! Next wave (${nextWave.title}) in ${nextWave.prepSeconds}s.`
        );
      }
    }
  }

  private clearRuntime(): void {
    this.sectors.clear();
    this.sessionToSector.clear();
    this.npcRuntime.clear();
    this.towerToArcher.clear();
    this.turretRuntime.clear();
    this.hazards.length = 0;
    this.phaseTimerSeconds = 0;
    this.matchElapsedSeconds = 0;
    this.initialPlayerCount = 0;
    this.currentWaveHpMultiplier = 1;
    this.currentWaveDamageMultiplier = 1;
    this.currentWaveBountyMultiplier = 1;
  }

  private resetSchema(ctx: GameModeContext): void {
    const td = ctx.state.towerDefense;
    td.waveNumber = 0;
    td.wavePhase = 'idle';
    td.waveTimerSeconds = 0;
    td.enemiesRemaining = 0;
    td.matchElapsedSeconds = 0;
    td.winnerSessionId = '';
    td.winnerName = '';
    td.spawnGateOpen = false;
    td.players.clear();
  }

  private setTimer(ctx: GameModeContext, nextSeconds: number): void {
    this.phaseTimerSeconds = nextSeconds;
    const rounded = Math.max(0, Math.ceil(nextSeconds));
    if (ctx.state.towerDefense.waveTimerSeconds !== rounded) {
      ctx.state.towerDefense.waveTimerSeconds = rounded;
    }
  }

  private initializeMatch(ctx: GameModeContext): void {
    ctx.syncMapResources();
    this.clearRuntime();
    this.resetSchema(ctx);
    ctx.state.npcs.clear();
    ctx.state.structures.clear();

    const mapSectors = ctx.map.sectors ?? [];
    const players: Array<[string, PlayerSchema]> = [];
    ctx.state.players.forEach((p, sid) => {
      if (p.hasChosenBuild) {
        players.push([sid, p]);
      }
    });
    players.sort((a, b) => a[1].joinOrder - b[1].joinOrder);

    const citadelDef = getStructureDefinition('td_sector_citadel');
    const assignedCount = Math.min(players.length, mapSectors.length);
    this.initialPlayerCount = assignedCount;

    for (let i = 0; i < assignedCount; i += 1) {
      const [sessionId, player] = players[i];
      const sector = mapSectors[i];
      player.color = sector.defaultColorHex;

      const snapped = citadelDef
        ? snapWorldToGrid(
            citadelDef,
            sector.objectivePos.x,
            sector.objectivePos.z,
            sector.objectivePos.rotationY,
            ctx.map.playableSize
          )
        : {
            x: sector.objectivePos.x,
            z: sector.objectivePos.z,
            rotationY: sector.objectivePos.rotationY,
          };

      const citadel = ctx.spawnStructure({
        structureId: 'td_sector_citadel',
        x: snapped.x,
        z: snapped.z,
        rotationY: snapped.rotationY,
        ownerSessionId: sessionId,
        sectorIndex: sector.sectorIndex,
        accentColor: sector.defaultColorHex,
      });

      const tdPlayer = new TowerDefensePlayerSchema();
      tdPlayer.sessionId = sessionId;
      tdPlayer.name = player.name;
      tdPlayer.color = sector.defaultColorHex;
      tdPlayer.sectorIndex = sector.sectorIndex;
      tdPlayer.gold = TD_STARTING_GOLD;
      tdPlayer.totalGoldEarned = TD_STARTING_GOLD;
      tdPlayer.baseHp = citadel?.hp ?? 1200;
      tdPlayer.baseMaxHp = citadel?.maxHp ?? 1200;
      tdPlayer.eliminated = false;
      ctx.state.towerDefense.players.set(sessionId, tdPlayer);

      this.sessionToSector.set(sessionId, sector.sectorIndex);
      this.sectors.set(sector.sectorIndex, {
        sector,
        ownerSessionId: sessionId,
        citadelStructureId: citadel?.id ?? null,
        spawnQueue: [],
        spawnTimerSeconds: 0,
        flowField: null,
        flowDirty: true,
        flowRebuildCooldown: 0,
        eliminated: false,
      });
    }

    const td = ctx.state.towerDefense;
    td.waveNumber = 1;
    td.wavePhase = 'prep';
    td.spawnGateOpen = false;
    this.setTimer(ctx, TD_INITIAL_PREP_SECONDS);
    td.enemiesRemaining = 0;
  }

  private beginActiveWave(ctx: GameModeContext, waveNumber: number): void {
    const wave = getTowerDefenseWaveDefinition(waveNumber);
    this.currentWaveHpMultiplier = wave.hpMultiplier ?? 1;
    this.currentWaveDamageMultiplier = wave.damageMultiplier ?? 1;
    this.currentWaveBountyMultiplier = wave.bountyMultiplier ?? 1;

    const templateQueue: Array<{ archetypeId: string; delaySeconds: number }> = [];
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i += 1) {
        templateQueue.push({
          archetypeId: group.archetypeId,
          delaySeconds: group.spawnIntervalSeconds,
        });
      }
    }

    this.sectors.forEach((sec) => {
      if (sec.eliminated) {
        return;
      }
      sec.spawnQueue = templateQueue.map((item) => ({ ...item }));
      sec.spawnTimerSeconds = 0.4;
      sec.flowDirty = true;
    });

    const td = ctx.state.towerDefense;
    td.waveNumber = wave.waveNumber;
    td.wavePhase = 'active';
    td.spawnGateOpen = true;
    this.setTimer(ctx, 0);
    td.enemiesRemaining = this.countRemainingEnemies(ctx);

    logger.info(
      {
        event: 'wave.started',
        mode: this.modeId,
        waveNumber: wave.waveNumber,
        waveTitle: wave.title,
        enemiesRemaining: td.enemiesRemaining,
      },
      `Tower Defense Wave ${wave.waveNumber} started`
    );
    ctx.broadcastSystemMessage(`Wave ${wave.waveNumber}: ${wave.title}!`);
    if (wave.bossAnnouncement) {
      ctx.broadcastSystemMessage(wave.bossAnnouncement);
    }
  }

  private stepSpawns(ctx: GameModeContext, dtSeconds: number): void {
    this.sectors.forEach((sec) => {
      if (sec.eliminated || sec.spawnQueue.length === 0) {
        return;
      }
      const activeInSector = this.countAliveHostilesInSector(ctx, sec.sector.sectorIndex);
      if (activeInSector >= MAX_ACTIVE_NPCS_PER_SECTOR) {
        return;
      }
      sec.spawnTimerSeconds -= dtSeconds;
      if (sec.spawnTimerSeconds > 0) {
        return;
      }
      const next = sec.spawnQueue.shift();
      if (!next) {
        return;
      }
      sec.spawnTimerSeconds = next.delaySeconds;
      const sx = sec.sector.monsterSpawnPos.x + (Math.random() - 0.5) * 1.4;
      const sz = sec.sector.monsterSpawnPos.z + (Math.random() - 0.5) * 1.4;
      const yaw = Math.atan2(
        sec.sector.objectivePos.x - sx,
        sec.sector.objectivePos.z - sz
      );
      const npc = ctx.spawnNpc({
        archetypeId: next.archetypeId,
        x: sx,
        y: 0.5,
        z: sz,
        rotationY: yaw,
        sectorIndex: sec.sector.sectorIndex,
        hpMultiplier: this.currentWaveHpMultiplier,
      });
      if (npc) {
        this.registerNpc(npc.id, sec.sector.sectorIndex, null);
      }
    });
  }

  private registerNpc(
    npcId: string,
    sectorIndex: number,
    towerStructureId: string | null
  ): void {
    this.npcRuntime.set(npcId, {
      sectorIndex,
      damageMultiplier: this.currentWaveDamageMultiplier,
      bountyMultiplier: this.currentWaveBountyMultiplier,
      attackCooldown: 0.25,
      specialCooldown: 3.2,
      auraCooldown: 2.8,
      hazardCooldown: 3.6,
      hasteSeconds: 0,
      hasteMultiplier: 1,
      deathTimer: DEATH_CORPSE_DURATION_SECONDS,
      towerStructureId,
      pendingHit: null,
      pendingSpecial: null,
      pendingShot: null,
    });
    if (towerStructureId) {
      this.towerToArcher.set(towerStructureId, npcId);
    }
  }

  private attachDefenseComponent(
    ctx: GameModeContext,
    structure: StructureSchema
  ): void {
    const def = getStructureDefinition(structure.structureId);
    if (!def) {
      return;
    }
    if (def.autoGarrison && !this.towerToArcher.has(structure.id)) {
      const archer = ctx.spawnNpc({
        archetypeId: def.autoGarrison.archetypeId,
        x: structure.x,
        y: def.autoGarrison.deckHeightMeters + 0.5,
        z: structure.z,
        rotationY: structure.rotationY,
        sectorIndex: structure.sectorIndex,
      });
      if (archer) {
        this.registerNpc(archer.id, structure.sectorIndex, structure.id);
      }
    }
    if (def.turret) {
      this.turretRuntime.set(structure.id, {
        cooldownSeconds: 0.3,
        pendingShot: null,
      });
    }
  }

  private detachDefenseComponent(ctx: GameModeContext, structureId: string): void {
    const archerId = this.towerToArcher.get(structureId);
    if (archerId) {
      this.towerToArcher.delete(structureId);
      this.npcRuntime.delete(archerId);
      ctx.removeNpc(archerId);
    }
    this.turretRuntime.delete(structureId);
  }

  private markSectorFlowDirty(sectorIndex: number): void {
    const sec = this.sectors.get(sectorIndex);
    if (sec) {
      sec.flowDirty = true;
    }
  }

  private stepFlowFields(ctx: GameModeContext, dtSeconds: number): void {
    const mapCol = ctx.getMapCollision();
    const allStructures = ctx.collectStructureSnapshots();
    this.sectors.forEach((sec) => {
      if (sec.eliminated) {
        return;
      }
      sec.flowRebuildCooldown = Math.max(0, sec.flowRebuildCooldown - dtSeconds);
      if (
        sec.flowField !== null &&
        (!sec.flowDirty || sec.flowRebuildCooldown > 0)
      ) {
        return;
      }
      const sectorStructs = allStructures.filter(
        (s) => s.sectorIndex === undefined || s.sectorIndex === sec.sector.sectorIndex
      );
      sec.flowField = buildDualPassFlowField({
        mapSize: ctx.map.playableSize,
        movementBoxes: mapCol.movementBoxes,
        movementCircles: mapCol.movementCircles,
        structures: sectorStructs,
        resolveDefinition: getStructureDefinition,
        sectorBounds: mapZoneToGridRange(sec.sector.playableBounds, ctx.map.playableSize),
        goalStructureId: sec.citadelStructureId ?? undefined,
      });
      sec.flowDirty = false;
      sec.flowRebuildCooldown = 0.2;
    });
  }

  private stepHostiles(ctx: GameModeContext, dtSeconds: number): void {
    const solidBoxGrid = ctx.getSolidBoxGrid?.();
    const staticCircleGrid = ctx.getStaticCircleGrid?.();
    const mapCol = ctx.getMapCollision();
    const solidBoxes: readonly WorldBox[] = solidBoxGrid
      ? []
      : [...ctx.getStructureColliders(), ...mapCol.movementBoxes];
    const mapCircles: readonly CircleCollider2D[] = mapCol.movementCircles;
    const allStructures = ctx.collectStructureSnapshots();

    const hostiles: NpcSchema[] = [];
    const toRemove: string[] = [];
    this.actorCollidersBuf.length = 0;
    this.colliderIndexBuf.clear();

    ctx.state.npcs.forEach((npc) => {
      if (npc.role !== 'attacker' && npc.role !== 'boss') {
        return;
      }
      if (!npc.alive) {
        npc.action = 'downed';
        const rt = this.npcRuntime.get(npc.id);
        if (rt) {
          rt.deathTimer -= dtSeconds;
          if (rt.deathTimer <= 0) {
            toRemove.push(npc.id);
          }
        }
        return;
      }
      hostiles.push(npc);
      const arch = getNpcArchetype(npc.archetypeId);
      this.colliderIndexBuf.set(npc.id, this.actorCollidersBuf.length);
      this.actorCollidersBuf.push({
        id: npc.id,
        x: npc.x,
        z: npc.z,
        radius: arch?.collisionRadius ?? 0.42,
      });
    });

    ctx.state.players.forEach((p) => {
      if (!p.alive || p.spectating) {
        return;
      }
      this.actorCollidersBuf.push({
        id: p.sessionId,
        x: p.x,
        z: p.z,
        radius: PLAYER_COLLISION_RADIUS,
      });
    });

    for (const npc of hostiles) {
      const rt = this.npcRuntime.get(npc.id);
      const arch = getNpcArchetype(npc.archetypeId);
      if (!rt || !arch) {
        continue;
      }
      const sec = this.sectors.get(rt.sectorIndex);
      if (!sec || sec.eliminated) {
        continue;
      }
      rt.attackCooldown = Math.max(0, rt.attackCooldown - dtSeconds);
      rt.specialCooldown = Math.max(0, rt.specialCooldown - dtSeconds);
      rt.auraCooldown = Math.max(0, rt.auraCooldown - dtSeconds);
      rt.hazardCooldown = Math.max(0, rt.hazardCooldown - dtSeconds);
      if (rt.hasteSeconds > 0) {
        rt.hasteSeconds = Math.max(0, rt.hasteSeconds - dtSeconds);
        if (rt.hasteSeconds <= 0) {
          rt.hasteMultiplier = 1;
        }
      }

      const ownerPlayer = ctx.state.players.get(sec.ownerSessionId);
      const targetPlayer =
        ownerPlayer && ownerPlayer.alive && !ownerPlayer.spectating
          ? ownerPlayer
          : null;

      // Support Aura (Battle Mage heals/hastes nearby allies in same sector)
      const aura = arch.combatTraits?.supportAura;
      if (aura && rt.auraCooldown <= 0) {
        rt.auraCooldown = aura.cooldownSeconds;
        let buffed = false;
        for (const ally of hostiles) {
          const allyRt = this.npcRuntime.get(ally.id);
          if (!allyRt || allyRt.sectorIndex !== rt.sectorIndex) {
            continue;
          }
          if (Math.hypot(ally.x - npc.x, ally.z - npc.z) <= aura.radiusMeters) {
            ally.hp = Math.min(ally.maxHp, ally.hp + aura.healAmount);
            allyRt.hasteSeconds = aura.durationSeconds;
            allyRt.hasteMultiplier = aura.speedMultiplier;
            buffed = true;
          }
        }
        if (buffed) {
          ctx.broadcastEvent(SERVER_EVENTS.NPC_BUFF_PULSE, {
            npcId: npc.id,
            effectId: aura.effectId,
            x: npc.x,
            y: 0.1,
            z: npc.z,
            radiusMeters: aura.radiusMeters,
            durationSeconds: aura.durationSeconds,
          });
        }
      }

      // Resolve pending special (Executioner 160° sweep / Berserker spin)
      if (rt.pendingSpecial) {
        npc.action = 'special_attack';
        rt.pendingSpecial.remainingWindupSeconds -= dtSeconds;
        if (rt.pendingSpecial.remainingWindupSeconds <= 0) {
          const spec = rt.pendingSpecial;
          rt.pendingSpecial = null;
          this.resolveSpecialAttack(ctx, npc, rt, spec, targetPlayer, allStructures);
        }
        continue;
      }

      // Resolve pending melee hit
      if (rt.pendingHit) {
        rt.pendingHit.remainingSeconds -= dtSeconds;
        if (rt.pendingHit.remainingSeconds <= 0) {
          const hit = rt.pendingHit;
          rt.pendingHit = null;
          if (hit.targetKind === 'player' && targetPlayer && targetPlayer.sessionId === hit.targetId) {
            if (Math.hypot(targetPlayer.x - npc.x, targetPlayer.z - npc.z) <= arch.attackRangeMeters + 1.2) {
              ctx.damagePlayer(targetPlayer.sessionId, hit.damage, npc.id, {
                x: targetPlayer.x,
                y: targetPlayer.y + 0.55,
                z: targetPlayer.z,
              });
            }
          } else if (hit.targetKind === 'structure') {
            ctx.damageStructure(hit.targetId, hit.damage, npc.id);
          }
        }
      }

      // Check special attack trigger (nearby player, or ranged caster targeting Citadel/breach blocker)
      if (arch.specialAttack && rt.specialCooldown <= 0 && !rt.pendingHit) {
        const sa = arch.specialAttack;
        let specialAimTarget: { x: number; z: number } | null = null;
        if (
          targetPlayer &&
          Math.hypot(targetPlayer.x - npc.x, targetPlayer.z - npc.z) <=
            Math.min(sa.rangeMeters, TD_PLAYER_SPECIAL_AGGRO_RADIUS)
        ) {
          specialAimTarget = { x: targetPlayer.x, z: targetPlayer.z };
        } else if (sa.rangeMeters >= 5 && sec.flowField) {
          const specialGuidance = sec.flowField.sampleGuidance(npc.x, npc.z);
          const candidateId = specialGuidance.blockingStructureId ?? sec.citadelStructureId;
          const candidateStruct = candidateId ? ctx.state.structures.get(candidateId) : undefined;
          if (candidateStruct) {
            const snap = allStructures.find((s) => s.id === candidateStruct.id);
            const distCandidate = snap
              ? distanceToStructureAabb(npc.x, npc.z, snap)
              : Math.hypot(candidateStruct.x - npc.x, candidateStruct.z - npc.z);
            if (distCandidate <= sa.rangeMeters) {
              specialAimTarget = { x: candidateStruct.x, z: candidateStruct.z };
            }
          }
        }
        if (specialAimTarget) {
          const aimYaw = Math.atan2(specialAimTarget.x - npc.x, specialAimTarget.z - npc.z);
          npc.rotationY = aimYaw;
          rt.specialCooldown = sa.cooldownSeconds;
          rt.attackCooldown = Math.max(rt.attackCooldown, sa.windupSeconds + 0.6);
          npc.action = 'special_attack';
          rt.pendingSpecial = {
            remainingWindupSeconds: sa.windupSeconds,
            centerX: npc.x,
            centerZ: npc.z,
            aimYaw,
            radiusMeters: sa.radiusMeters,
            damage: Math.round(sa.damage * rt.damageMultiplier),
            structureDamageMultiplier: sa.structureDamageMultiplier,
            sweepArcCos: arch.combatTraits?.sweepArcCos,
          };
          ctx.broadcastEvent(SERVER_EVENTS.NPC_SPECIAL_ATTACK, {
            npcId: npc.id,
            archetypeId: npc.archetypeId,
            effectId: sa.shaderEffectId,
            clipName: sa.clipName,
            x: npc.x,
            y: 0.05,
            z: npc.z,
            radiusMeters: sa.radiusMeters,
            windupSeconds: sa.windupSeconds,
            durationSeconds: sa.durationSeconds,
            aimYaw,
            colorPrimary: sa.colorPrimary,
            colorSecondary: sa.colorSecondary,
          });
          continue;
        }
      }

      // Ranged NPC logic (Crossbowman & Battle Mage)
      const rangedDist = arch.combatTraits?.rangedPreferredRangeMeters;
      if (rangedDist && targetPlayer) {
        const distToPlayer = Math.hypot(targetPlayer.x - npc.x, targetPlayer.z - npc.z);
        const hasLos = solidBoxGrid
          ? findEarliestBoxHitInGrid(
              { x: npc.x, y: 1.0, z: npc.z },
              { x: targetPlayer.x, y: 1.0, z: targetPlayer.z },
              solidBoxGrid
            ) === null
          : true;
        if (distToPlayer <= Math.min(rangedDist, TD_PLAYER_RANGED_AGGRO_RADIUS) && hasLos) {
          const aimYaw = Math.atan2(targetPlayer.x - npc.x, targetPlayer.z - npc.z);
          setNpcYaw(npc, aimYaw);
          const hazardTrait = arch.combatTraits?.areaDenialHazard;
          const projId =
            hazardTrait && rt.hazardCooldown <= 0
              ? hazardTrait.projectileId
              : arch.projectileId;
          if (rt.attackCooldown <= 0 && projId) {
            if (hazardTrait && projId === hazardTrait.projectileId) {
              rt.hazardCooldown = hazardTrait.cooldownSeconds;
            }
            rt.attackCooldown = arch.attackCooldownSeconds;
            npc.action = 'attack';
            this.fireHostileProjectile(ctx, npc, rt, targetPlayer, projId);
          } else {
            npc.action = 'idle';
          }
          continue;
        }
      }

      // Player close aggro melee
      if (
        targetPlayer &&
        Math.hypot(targetPlayer.x - npc.x, targetPlayer.z - npc.z) <=
          Math.min(arch.aggroRadiusMeters, TD_PLAYER_MELEE_AGGRO_RADIUS)
      ) {
        const dx = targetPlayer.x - npc.x;
        const dz = targetPlayer.z - npc.z;
        const dist = Math.hypot(dx, dz);
        setNpcYaw(npc, Math.atan2(dx, dz));
        if (dist <= arch.attackRangeMeters + PLAYER_COLLISION_RADIUS) {
          if (rt.attackCooldown <= 0 && !rt.pendingHit) {
            rt.attackCooldown = arch.attackCooldownSeconds;
            npc.action = 'attack';
            rt.pendingHit = {
              remainingSeconds: arch.attackReleaseOffsetSeconds,
              targetKind: 'player',
              targetId: targetPlayer.sessionId,
              damage: Math.round(arch.attackDamage * rt.damageMultiplier),
            };
            this.emitNpcAttackEvent(ctx, npc, arch, targetPlayer.sessionId);
          } else if (!rt.pendingHit) {
            npc.action = 'idle';
          }
          continue;
        }
        this.moveNpc(
          npc,
          dx / Math.max(0.01, dist),
          dz / Math.max(0.01, dist),
          arch.moveSpeed * rt.hasteMultiplier,
          arch.collisionRadius,
          ctx.map.playableSize,
          solidBoxes,
          solidBoxGrid,
          staticCircleGrid,
          mapCircles,
          dtSeconds
        );
        if (!rt.pendingHit) {
          npc.action = 'move';
        }
        continue;
      }

      // Follow per-sector dual-pass flow field toward Citadel (or breach blocker)
      const flow = sec.flowField;
      if (!flow) {
        continue;
      }
      const guidance = flow.sampleGuidance(npc.x, npc.z);
      const blockerId = guidance.blockingStructureId ?? sec.citadelStructureId;
      const targetStruct = blockerId ? ctx.state.structures.get(blockerId) : undefined;
      if (targetStruct) {
        const snap = allStructures.find((s) => s.id === targetStruct.id);
        const distStruct = snap
          ? distanceToStructureAabb(npc.x, npc.z, snap)
          : Math.hypot(targetStruct.x - npc.x, targetStruct.z - npc.z);
        const shouldAttack =
          guidance.mode === 'breach' ||
          guidance.mode === 'at_goal' ||
          targetStruct.id === sec.citadelStructureId;
        if (shouldAttack && distStruct <= arch.attackRangeMeters + arch.collisionRadius + 0.25) {
          setNpcYaw(npc, Math.atan2(targetStruct.x - npc.x, targetStruct.z - npc.z));
          if (rt.attackCooldown <= 0 && !rt.pendingHit) {
            rt.attackCooldown = arch.attackCooldownSeconds;
            npc.action = 'attack';
            const hazardTrait = arch.combatTraits?.areaDenialHazard;
            const structProjId = arch.projectileId
              ? hazardTrait && rt.hazardCooldown <= 0
                ? hazardTrait.projectileId
                : arch.projectileId
              : null;
            if (structProjId) {
              if (hazardTrait && structProjId === hazardTrait.projectileId) {
                rt.hazardCooldown = hazardTrait.cooldownSeconds;
              }
              this.fireHostileProjectileToPoint(
                ctx,
                npc,
                rt,
                targetStruct.id,
                { x: targetStruct.x, y: 1.0, z: targetStruct.z },
                structProjId
              );
            } else {
              rt.pendingHit = {
                remainingSeconds: arch.attackReleaseOffsetSeconds,
                targetKind: 'structure',
                targetId: targetStruct.id,
                damage: Math.max(
                  1,
                  Math.round(
                    arch.attackDamage *
                      rt.damageMultiplier *
                      arch.structureDamageMultiplier
                  )
                ),
              };
              this.emitNpcAttackEvent(ctx, npc, arch, targetStruct.id);
            }
          } else if (!rt.pendingHit) {
            npc.action = 'idle';
          }
          continue;
        }
      }

      if (Math.abs(guidance.dirX) > 1e-3 || Math.abs(guidance.dirZ) > 1e-3) {
        setNpcYaw(npc, Math.atan2(guidance.dirX, guidance.dirZ));
        this.moveNpc(
          npc,
          guidance.dirX,
          guidance.dirZ,
          arch.moveSpeed * rt.hasteMultiplier,
          arch.collisionRadius,
          ctx.map.playableSize,
          solidBoxes,
          solidBoxGrid,
          staticCircleGrid,
          mapCircles,
          dtSeconds
        );
        if (!rt.pendingHit) {
          npc.action = 'move';
        }
      } else if (!rt.pendingHit) {
        npc.action = 'idle';
      }
    }

    for (const id of toRemove) {
      this.npcRuntime.delete(id);
      ctx.removeNpc(id);
    }
  }

  private emitNpcAttackEvent(
    ctx: GameModeContext,
    npc: NpcSchema,
    arch: NpcArchetypeDefinition,
    targetId: string
  ): void {
    const fx = arch.attackEffect;
    ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
      npcId: npc.id,
      archetypeId: npc.archetypeId,
      targetId,
      aimYaw: npc.rotationY,
      clipName: arch.animations.attack,
      x: npc.x,
      y: npc.y,
      z: npc.z,
      ...(fx
        ? {
            effectId: fx.shaderEffectId,
            radiusMeters: fx.radiusMeters,
            durationSeconds: fx.durationSeconds,
            colorPrimary: fx.colorPrimary,
            colorSecondary: fx.colorSecondary,
          }
        : {}),
    });
  }

  private fireHostileProjectile(
    ctx: GameModeContext,
    npc: NpcSchema,
    rt: TdNpcRuntime,
    target: PlayerSchema,
    projectileId: string
  ): void {
    this.fireHostileProjectileToPoint(
      ctx,
      npc,
      rt,
      target.sessionId,
      { x: target.x, y: target.y + 0.5, z: target.z },
      projectileId
    );
  }

  private fireHostileProjectileToPoint(
    ctx: GameModeContext,
    npc: NpcSchema,
    rt: TdNpcRuntime,
    targetId: string,
    targetPos: Vec3,
    projectileId: string
  ): void {
    const def = getProjectileDefinition(projectileId);
    const arch = getNpcArchetype(npc.archetypeId);
    if (!def || !arch) {
      return;
    }
    const origin: Vec3 = {
      x: npc.x + Math.sin(npc.rotationY) * 0.5,
      y: npc.y + 0.72,
      z: npc.z + Math.cos(npc.rotationY) * 0.5,
    };
    const dx = targetPos.x - origin.x;
    const dz = targetPos.z - origin.z;
    const horiz = Math.hypot(dx, dz);
    const flightTime = horiz / Math.max(1, def.physics.speedMetersPerSec);
    const leadDy =
      targetPos.y - origin.y + 0.5 * def.physics.gravityMetersPerSec2 * flightTime * flightTime;
    const len = Math.hypot(dx, leadDy, dz) || 1;
    ctx.spawnProjectile({
      ownerId: npc.id,
      definitionId: projectileId,
      origin,
      direction: { x: dx / len, y: leadDy / len, z: dz / len },
      damageOverride: Math.max(1, Math.round(arch.attackDamage * rt.damageMultiplier)),
    });
    this.emitNpcAttackEvent(ctx, npc, arch, targetId);
  }

  private resolveSpecialAttack(
    ctx: GameModeContext,
    npc: NpcSchema,
    _rt: TdNpcRuntime,
    spec: PendingNpcSpecial,
    targetPlayer: PlayerSchema | null,
    structures: readonly StructureSnapshot[]
  ): void {
    const fwdX = Math.sin(spec.aimYaw);
    const fwdZ = Math.cos(spec.aimYaw);

    if (targetPlayer) {
      const dx = targetPlayer.x - spec.centerX;
      const dz = targetPlayer.z - spec.centerZ;
      const dist = Math.hypot(dx, dz);
      const inArc =
        !spec.sweepArcCos ||
        dist < 0.1 ||
        (fwdX * dx + fwdZ * dz) / dist >= spec.sweepArcCos;
      if (dist <= spec.radiusMeters && inArc) {
        ctx.damagePlayer(targetPlayer.sessionId, spec.damage, npc.id, {
          x: targetPlayer.x,
          y: targetPlayer.y + 0.6,
          z: targetPlayer.z,
        });
      }
    }
    const structDmg = Math.max(1, Math.round(spec.damage * spec.structureDamageMultiplier));
    for (const s of structures) {
      if (s.sectorIndex !== undefined && s.sectorIndex !== npc.sectorIndex) {
        continue;
      }
      if (distanceToStructureAabb(spec.centerX, spec.centerZ, s) <= spec.radiusMeters) {
        ctx.damageStructure(s.id, structDmg, npc.id);
      }
    }
  }

  private stepDefenders(ctx: GameModeContext, dtSeconds: number): void {
    ctx.state.npcs.forEach((npc) => {
      if (!npc.alive || npc.role !== 'defender') {
        return;
      }
      const rt = this.npcRuntime.get(npc.id);
      const arch = getNpcArchetype(npc.archetypeId);
      if (!rt || !arch) {
        return;
      }
      rt.attackCooldown = Math.max(0, rt.attackCooldown - dtSeconds);
      if (rt.pendingShot) {
        rt.pendingShot.remainingSeconds -= dtSeconds;
        if (rt.pendingShot.remainingSeconds <= 0) {
          const shot = rt.pendingShot;
          rt.pendingShot = null;
          this.launchArrow(ctx, npc.id, { x: npc.x, y: npc.y + 0.75, z: npc.z }, shot);
        }
      }
      if (rt.attackCooldown > 0 || !arch.projectileId) {
        return;
      }
      const target = this.findBestHostileInSector(
        ctx,
        rt.sectorIndex,
        npc.x,
        npc.z,
        arch.attackRangeMeters
      );
      if (!target) {
        if (!rt.pendingShot) {
          npc.action = 'idle';
        }
        return;
      }
      const yaw = Math.atan2(target.x - npc.x, target.z - npc.z);
      npc.rotationY = yaw;
      rt.attackCooldown = arch.attackCooldownSeconds;
      npc.action = 'attack';
      rt.pendingShot = {
        remainingSeconds: arch.attackReleaseOffsetSeconds,
        targetNpcId: target.id,
        projectileId: arch.projectileId,
        muzzleHeight: npc.y + 0.75,
        muzzleExitRadius: 1.62,
        damageOverride: arch.attackDamage,
        fallbackPos: { x: target.x, y: target.y + 0.6, z: target.z },
      };
      ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
        npcId: npc.id,
        archetypeId: npc.archetypeId,
        targetId: target.id,
        aimYaw: yaw,
        clipName: arch.animations.attack,
      });
    });
  }

  private stepTurrets(ctx: GameModeContext, dtSeconds: number): void {
    this.turretRuntime.forEach((tr, structId) => {
      const struct = ctx.state.structures.get(structId);
      const def = struct ? getStructureDefinition(struct.structureId) : undefined;
      const turret = def?.turret;
      if (!struct || !turret) {
        return;
      }
      tr.cooldownSeconds = Math.max(0, tr.cooldownSeconds - dtSeconds);
      if (tr.pendingShot) {
        tr.pendingShot.remainingSeconds -= dtSeconds;
        if (tr.pendingShot.remainingSeconds <= 0) {
          const shot = tr.pendingShot;
          tr.pendingShot = null;
          this.launchArrow(
            ctx,
            struct.id,
            { x: struct.x, y: shot.muzzleHeight, z: struct.z },
            shot
          );
        }
      }
      if (tr.cooldownSeconds > 0) {
        return;
      }
      const target = this.findBestHostileInSector(
        ctx,
        struct.sectorIndex,
        struct.x,
        struct.z,
        turret.rangeMeters
      );
      if (!target) {
        return;
      }
      const aimYaw = Math.atan2(target.x - struct.x, target.z - struct.z);
      const isArcane = struct.structureId === 'arcane_watchtower';
      const muzzleExitRadius = isArcane ? 0.55 : 0.92;
      const dx0 = target.x - struct.x;
      const dz0 = target.z - struct.z;
      const h0 = Math.hypot(dx0, dz0) || 1;
      const dirX0 = dx0 / h0;
      const dirZ0 = dz0 / h0;
      const muzzleX = struct.x + dirX0 * muzzleExitRadius;
      const muzzleZ = struct.z + dirZ0 * muzzleExitRadius;
      const muzzleHeight = turret.muzzleHeightMeters;
      tr.cooldownSeconds = turret.cooldownSeconds;
      tr.pendingShot = {
        remainingSeconds: turret.releaseOffsetSeconds,
        targetNpcId: target.id,
        projectileId: turret.projectileId,
        muzzleHeight,
        muzzleExitRadius,
        damageOverride: turret.damage,
        fallbackPos: { x: target.x, y: target.y + 0.7, z: target.z },
      };
      ctx.broadcastEvent(SERVER_EVENTS.STRUCTURE_ATTACK, {
        structureId: struct.id,
        structureTypeId: struct.structureId,
        targetId: target.id,
        aimYaw,
        x: struct.x,
        y: 0,
        z: struct.z,
        muzzleHeightMeters: muzzleHeight,
        muzzleX,
        muzzleZ,
        targetX: target.x,
        targetY: target.y + 0.65,
        targetZ: target.z,
        fireVfxId: turret.fireVfxId,
      });
    });
  }

  private launchArrow(
    ctx: GameModeContext,
    ownerId: string,
    origin: Vec3,
    shot: PendingTowerShot
  ): void {
    const target = ctx.state.npcs.get(shot.targetNpcId);
    const tx = target && target.alive ? target.x : shot.fallbackPos.x;
    const ty = target && target.alive ? target.y + 0.65 : shot.fallbackPos.y;
    const tz = target && target.alive ? target.z : shot.fallbackPos.z;
    const projDef = getProjectileDefinition(shot.projectileId);
    const speed = projDef?.physics.speedMetersPerSec ?? 28;
    const gravity = projDef?.physics.gravityMetersPerSec2 ?? 0;

    // Turret shots ignore their own structure's WorldBox (ownerId === struct.id) so they
    // spawn right at the centered ballista spear tip / floating crystal.
    // Garrisoned archers (wood_tower, ownerId === npc.id) still clear the 3x3 AABB.
    const rawDx = tx - origin.x;
    const rawDz = tz - origin.z;
    const rawHoriz = Math.hypot(rawDx, rawDz) || 1;
    const dirX = rawDx / rawHoriz;
    const dirZ = rawDz / rawHoriz;
    const exitDist =
      shot.muzzleExitRadius < 1.2
        ? shot.muzzleExitRadius
        : shot.muzzleExitRadius / Math.max(Math.abs(dirX), Math.abs(dirZ), 0.01) + 0.16;
    const spawnOrigin: Vec3 = {
      x: origin.x + dirX * exitDist,
      y: origin.y,
      z: origin.z + dirZ * exitDist,
    };

    const dx = tx - spawnOrigin.x;
    const dz = tz - spawnOrigin.z;
    const horiz = Math.hypot(dx, dz);
    const flightTime = horiz / Math.max(1, speed);
    const dy = ty - spawnOrigin.y + 0.5 * gravity * flightTime * flightTime;
    const len = Math.hypot(dx, dy, dz) || 1;
    ctx.spawnProjectile({
      ownerId,
      definitionId: shot.projectileId,
      origin: spawnOrigin,
      direction: { x: dx / len, y: dy / len, z: dz / len },
      damageOverride: shot.damageOverride,
    });
  }

  private stepHazards(ctx: GameModeContext, dtSeconds: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i -= 1) {
      const hz = this.hazards[i];
      hz.remainingSeconds -= dtSeconds;
      if (hz.remainingSeconds <= 0) {
        this.hazards.splice(i, 1);
        continue;
      }
      hz.tickAccumSeconds -= dtSeconds;
      if (hz.tickAccumSeconds > 0) {
        continue;
      }
      hz.tickAccumSeconds = 0.5;
      const sec = this.sectors.get(hz.sectorIndex);
      if (!sec || sec.eliminated) {
        continue;
      }
      const p = ctx.state.players.get(sec.ownerSessionId);
      if (
        p &&
        p.alive &&
        !p.spectating &&
        Math.hypot(p.x - hz.x, p.z - hz.z) <= hz.radiusMeters
      ) {
        ctx.damagePlayer(p.sessionId, Math.max(1, Math.round(hz.damagePerSecond * 0.5)), hz.ownerNpcId, {
          x: p.x,
          y: p.y + 0.3,
          z: p.z,
        });
      }
    }
  }

  private findBestHostileInSector(
    ctx: GameModeContext,
    sectorIndex: number,
    ox: number,
    oz: number,
    range: number
  ): NpcSchema | null {
    const sec = this.sectors.get(sectorIndex);
    if (!sec) {
      return null;
    }
    let best: NpcSchema | null = null;
    let bestScore = Infinity;
    ctx.state.npcs.forEach((npc) => {
      if (!npc.alive || (npc.role !== 'attacker' && npc.role !== 'boss')) {
        return;
      }
      if (npc.sectorIndex !== sectorIndex) {
        return;
      }
      const distTower = Math.hypot(npc.x - ox, npc.z - oz);
      if (distTower > range) {
        return;
      }
      const distCitadel = Math.hypot(
        npc.x - sec.sector.objectivePos.x,
        npc.z - sec.sector.objectivePos.z
      );
      const score = distCitadel * 0.7 + distTower * 0.3;
      if (score < bestScore) {
        bestScore = score;
        best = npc;
      }
    });
    return best;
  }

  private eliminateSector(
    ctx: GameModeContext,
    sessionId: string,
    reason: 'player_died' | 'base_destroyed'
  ): void {
    const td = ctx.state.towerDefense;
    if (td.wavePhase === 'victory' || td.wavePhase === 'defeat') {
      return;
    }
    const tdPlayer = td.players.get(sessionId);
    const sectorIdx = this.sessionToSector.get(sessionId);
    const sec = sectorIdx !== undefined ? this.sectors.get(sectorIdx) : undefined;
    if (!tdPlayer || tdPlayer.eliminated || !sec) {
      return;
    }

    tdPlayer.eliminated = true;
    tdPlayer.eliminatedWave = Math.max(1, td.waveNumber);
    tdPlayer.eliminatedReason = reason;
    sec.eliminated = true;
    sec.spawnQueue.length = 0;

    const player = ctx.state.players.get(sessionId);
    if (player) {
      player.alive = false;
      player.spectating = true;
    }
    ctx.setPlayerSpectating?.(sessionId, true);

    // Clear hostiles & hazards belonging to eliminated sector
    const removeNpcIds: string[] = [];
    ctx.state.npcs.forEach((npc, id) => {
      if (npc.sectorIndex === sec.sector.sectorIndex && (npc.role === 'attacker' || npc.role === 'boss')) {
        removeNpcIds.push(id);
      }
    });
    for (const id of removeNpcIds) {
      this.npcRuntime.delete(id);
      ctx.removeNpc(id);
    }

    ctx.broadcastEvent(SERVER_EVENTS.TD_SECTOR_ELIMINATED, {
      sessionId,
      playerName: tdPlayer.name,
      sectorIndex: sec.sector.sectorIndex,
      waveNumber: tdPlayer.eliminatedWave,
      reason,
    });
    ctx.broadcastSystemMessage(
      reason === 'base_destroyed'
        ? `${tdPlayer.name}'s Citadel fell on Wave ${tdPlayer.eliminatedWave}!`
        : `${tdPlayer.name} fell in battle on Wave ${tdPlayer.eliminatedWave}!`
    );

    // Check solo defeat vs multiplayer last-player-standing victory
    const alive: TowerDefensePlayerSchema[] = [];
    td.players.forEach((p) => {
      if (!p.eliminated) {
        alive.push(p);
      }
    });

    if (this.initialPlayerCount <= 1) {
      if (alive.length === 0) {
        td.wavePhase = 'defeat';
        td.spawnGateOpen = false;
        this.setTimer(ctx, 0);
        ctx.broadcastSystemMessage(`Defeat! You survived until Wave ${td.waveNumber}.`);
      }
      return;
    }

    if (alive.length <= 1) {
      td.wavePhase = 'victory';
      td.spawnGateOpen = false;
      this.setTimer(ctx, 0);
      if (alive.length === 1) {
        td.winnerSessionId = alive[0].sessionId;
        td.winnerName = alive[0].name;
        ctx.broadcastSystemMessage(
          `Victory! ${alive[0].name} is the last defender standing!`
        );
      }
    }
  }

  private countAliveHostilesInSector(ctx: GameModeContext, sectorIndex: number): number {
    let count = 0;
    ctx.state.npcs.forEach((npc) => {
      if (
        npc.alive &&
        npc.sectorIndex === sectorIndex &&
        (npc.role === 'attacker' || npc.role === 'boss')
      ) {
        count += 1;
      }
    });
    return count;
  }

  private countRemainingEnemies(ctx: GameModeContext): number {
    let total = 0;
    this.sectors.forEach((sec) => {
      if (!sec.eliminated) {
        total += sec.spawnQueue.length;
        total += this.countAliveHostilesInSector(ctx, sec.sector.sectorIndex);
      }
    });
    return total;
  }

  private findSectorForPoint(x: number, z: number): number {
    let found = -1;
    this.sectors.forEach((sec) => {
      if (found < 0 && isInsideZone(x, z, sec.sector.playableBounds)) {
        found = sec.sector.sectorIndex;
      }
    });
    return found;
  }

  private moveNpc(
    npc: NpcSchema,
    dirX: number,
    dirZ: number,
    speed: number,
    radius: number,
    mapSize: number,
    solidBoxes: readonly WorldBox[],
    solidBoxGrid: SpatialBoxGrid | undefined,
    staticCircleGrid: SpatialCircleGrid | undefined,
    mapCircles: readonly CircleCollider2D[],
    dtSeconds: number
  ): void {
    const half = mapSize / 2 - radius;
    const clamped = stepSweptCircleMovement(
      npc.x,
      npc.z,
      npc.x + dirX * speed * dtSeconds,
      npc.z + dirZ * speed * dtSeconds,
      radius,
      solidBoxes,
      this.actorCollidersBuf,
      half,
      mapCircles,
      solidBoxGrid,
      { excludeActorId: npc.id, staticCircleGrid }
    );
    npc.x = clamped.x;
    npc.z = clamped.z;
    // Hard-clamp hostile NPCs strictly inside their assigned sector bounds
    if (npc.role === 'attacker' || npc.role === 'boss') {
      const sec = this.sectors.get(npc.sectorIndex);
      if (sec) {
        const b = sec.sector.playableBounds;
        const allowOuterSpawnZ =
          sec.sector.monsterSpawnPos.z < b.minZ
            ? sec.sector.monsterSpawnPos.z - 2
            : b.minZ + radius;
        const allowMaxSpawnZ =
          sec.sector.monsterSpawnPos.z > b.maxZ
            ? sec.sector.monsterSpawnPos.z + 2
            : b.maxZ - radius;
        const allowOuterSpawnX =
          sec.sector.monsterSpawnPos.x < b.minX
            ? sec.sector.monsterSpawnPos.x - 2
            : b.minX + radius;
        const allowMaxSpawnX =
          sec.sector.monsterSpawnPos.x > b.maxX
            ? sec.sector.monsterSpawnPos.x + 2
            : b.maxX - radius;
        npc.x = Math.max(allowOuterSpawnX, Math.min(allowMaxSpawnX, npc.x));
        npc.z = Math.max(allowOuterSpawnZ, Math.min(allowMaxSpawnZ, npc.z));
      }
    }
    const idx = this.colliderIndexBuf.get(npc.id);
    if (idx !== undefined) {
      this.actorCollidersBuf[idx].x = npc.x;
      this.actorCollidersBuf[idx].z = npc.z;
    }
  }
}
