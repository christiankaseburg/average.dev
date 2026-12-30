import { performance } from 'node:perf_hooks';
import {
  PLAYER_COLLISION_RADIUS,
  SERVER_EVENTS,
  buildDualPassFlowField,
  findEarliestBoxHit,
  findEarliestBoxHitInGrid,
  getNpcArchetype,
  getProjectileDefinition,
  getStructureDefinition,
  normalizeYaw,
  stepSweptCircleMovement,
  type CircleCollider2D,
  type FlowFieldResult,
  type NpcArchetypeDefinition,
  type SpatialBoxGrid,
  type SpatialCircleGrid,
  type StructureSnapshot,
  type Vec3,
  type WorldBox,
} from '@average.dev/palisade-shared';
import {
  recordFlowFieldRebuild,
  type FlowFieldTrigger,
} from '../observability';
import type { NpcSchema, PlayerSchema, StructureSchema } from '../rooms/schema/GameState';
import type { GameModeContext } from './GameModeHandler';

interface PendingNpcHit {
  remainingSeconds: number;
  targetKind: 'player' | 'structure';
  targetId: string;
  damage: number;
}

interface PendingSpecialAttack {
  remainingWindupSeconds: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  radiusMeters: number;
  damage: number;
  structureDamageMultiplier: number;
}

interface PendingTowerShot {
  remainingSeconds: number;
  targetNpcId: string;
  projectileId: string;
  origin: Vec3;
  fallbackTargetPos: Vec3;
  damageOverride: number;
}

interface PendingTurretShot {
  remainingSeconds: number;
  targetNpcId: string;
  projectileId: string;
  muzzleHeight: number;
  muzzleExitRadius: number;
  damageOverride: number;
  fallbackPos: Vec3;
}

interface TurretRuntimeData {
  cooldownSeconds: number;
  pendingShot: PendingTurretShot | null;
}

interface NpcRuntimeData {
  attackCooldown: number;
  specialCooldown: number;
  deathTimer: number;
  aggroPlayerId: string | null;
  aggroGraceSeconds: number;
  losCheckCooldown: number;
  lastLosResult: boolean;
  lastLosTargetId: string | null;
  towerStructureId: string | null;
  pendingHit: PendingNpcHit | null;
  pendingSpecial: PendingSpecialAttack | null;
  pendingShot: PendingTowerShot | null;
}

interface MutableCircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
}

interface CachedDestructible {
  readonly snapshot: StructureSnapshot;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly isOpenGate: boolean;
}

const DEATH_CORPSE_DURATION_SECONDS = 2.0;
const AGGRO_LOS_GRACE_SECONDS = 0.65;
const YAW_DEADBAND_RAD = 0.03;
const STRUCT_GRID_CELL_SIZE = 4;
const STRUCT_GRID_INV_CELL = 1 / STRUCT_GRID_CELL_SIZE;
const STRUCT_KEY_BIAS = 32768;

function packStructCellKey(cx: number, cz: number): number {
  return ((cx + STRUCT_KEY_BIAS) << 16) | ((cz + STRUCT_KEY_BIAS) & 0xffff);
}

function setNpcRotationY(npc: NpcSchema, nextYaw: number): void {
  if (Math.abs(normalizeYaw(nextYaw - npc.rotationY)) > YAW_DEADBAND_RAD) {
    npc.rotationY = nextYaw;
  }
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
  structure: StructureSnapshot
): number {
  const def = getStructureDefinition(structure.structureId);
  const halfW = (def?.gridFootprint.widthCells ?? 1) * 0.5;
  const halfD = (def?.gridFootprint.depthCells ?? 1) * 0.5;
  const quarter = Math.round(Math.abs(structure.rotationY) / (Math.PI / 2)) % 2;
  const ex = quarter === 1 ? halfD : halfW;
  const ez = quarter === 1 ? halfW : halfD;
  return distanceToAabb2D(
    x,
    z,
    structure.x - ex,
    structure.x + ex,
    structure.z - ez,
    structure.z + ez
  );
}

/**
 * Authoritative Survivor NPC AI system handling:
 * 1. Dual-pass flow-field maze navigation vs sealed-base gate/wall breaching
 * 2. Player proximity aggro & leash pursuit (staggered ~5 Hz LOS raycasts)
 * 3. Boss special attack windup telegraphs & AoE resolution
 * 4. Wood Tower garrisoned archer targeting & 3D arrow firing over palisade walls
 */
export class NpcAiSystem {
  private readonly runtime = new Map<string, NpcRuntimeData>();
  private readonly towerToArcher = new Map<string, string>();
  private readonly turretRuntime = new Map<string, TurretRuntimeData>();
  private flowField: FlowFieldResult | null = null;
  private flowDirty = true;
  private flowUrgent = false;
  private pendingFlowTrigger: FlowFieldTrigger = 'match_start';
  private flowRebuildCooldownSeconds = 0;
  private nextLosStaggerSlot = 0;

  // Per-tick reusable scratch buffers
  private readonly alivePlayersBuf: PlayerSchema[] = [];
  private readonly hostilesBuf: NpcSchema[] = [];
  private readonly npcListBuf: NpcSchema[] = [];
  private readonly toRemoveBuf: string[] = [];
  private readonly sharedActorColliders: MutableCircleCollider[] = [];
  private readonly hostileColliderIndex = new Map<string, number>();

  // Structure lookup + 4m spatial index cache (rebuilt only when snapshot ref changes)
  private cachedStructureSnapshots: readonly StructureSnapshot[] | null = null;
  private readonly cachedStructuresById = new Map<string, StructureSnapshot>();
  private cachedKeepStructure: StructureSnapshot | undefined;
  private readonly cachedDestructibles: CachedDestructible[] = [];
  private readonly cachedStructureGrid = new Map<number, number[]>();
  private structureVisitStamps = new Uint32Array(0);
  private structureStamp = 0;

  reset(): void {
    this.runtime.clear();
    this.towerToArcher.clear();
    this.turretRuntime.clear();
    this.flowField = null;
    this.flowDirty = true;
    this.flowUrgent = false;
    this.pendingFlowTrigger = 'match_start';
    this.flowRebuildCooldownSeconds = 0;
    this.nextLosStaggerSlot = 0;
    this.alivePlayersBuf.length = 0;
    this.hostilesBuf.length = 0;
    this.npcListBuf.length = 0;
    this.toRemoveBuf.length = 0;
    this.sharedActorColliders.length = 0;
    this.hostileColliderIndex.clear();
    this.cachedStructureSnapshots = null;
    this.cachedStructuresById.clear();
    this.cachedKeepStructure = undefined;
    this.cachedDestructibles.length = 0;
    this.cachedStructureGrid.clear();
    this.structureStamp = 0;
  }

  markFlowDirty(urgent = false, trigger: FlowFieldTrigger = 'placed'): void {
    this.flowDirty = true;
    this.pendingFlowTrigger = trigger;
    if (urgent) {
      this.flowUrgent = true;
    }
  }

  registerNpc(npcId: string, towerStructureId: string | null = null): void {
    this.runtime.set(npcId, {
      attackCooldown: 0.2,
      specialCooldown: 3.5,
      deathTimer: DEATH_CORPSE_DURATION_SECONDS,
      aggroPlayerId: null,
      aggroGraceSeconds: 0,
      losCheckCooldown: 0,
      lastLosResult: false,
      lastLosTargetId: null,
      towerStructureId,
      pendingHit: null,
      pendingSpecial: null,
      pendingShot: null,
    });
    if (towerStructureId) {
      this.towerToArcher.set(towerStructureId, npcId);
    }
  }

  unregisterNpc(npcId: string): void {
    const rt = this.runtime.get(npcId);
    if (rt?.towerStructureId) {
      this.towerToArcher.delete(rt.towerStructureId);
    }
    this.runtime.delete(npcId);
  }

  getArcherForTower(towerStructureId: string): string | undefined {
    return this.towerToArcher.get(towerStructureId);
  }

  onTowerPlaced(ctx: GameModeContext, structure: StructureSchema): void {
    const def = getStructureDefinition(structure.structureId);
    if (!def) {
      return;
    }
    if (def.turret && !this.turretRuntime.has(structure.id)) {
      this.turretRuntime.set(structure.id, {
        cooldownSeconds: 0.25,
        pendingShot: null,
      });
    }
    if (!def.autoGarrison) {
      return;
    }
    if (this.towerToArcher.has(structure.id)) {
      return;
    }
    const archer = ctx.spawnNpc({
      archetypeId: def.autoGarrison.archetypeId,
      x: structure.x,
      y: def.autoGarrison.deckHeightMeters + 0.5,
      z: structure.z,
      rotationY: structure.rotationY,
    });
    if (archer) {
      this.registerNpc(archer.id, structure.id);
    }
  }

  onTowerRemoved(ctx: GameModeContext, structureId: string): void {
    this.turretRuntime.delete(structureId);
    const archerId = this.towerToArcher.get(structureId);
    if (!archerId) {
      return;
    }
    this.towerToArcher.delete(structureId);
    this.runtime.delete(archerId);
    ctx.removeNpc(archerId);
  }

  countAliveHostiles(ctx: GameModeContext): number {
    let count = 0;
    ctx.state.npcs.forEach((npc) => {
      if (npc.alive && (npc.role === 'attacker' || npc.role === 'boss')) {
        count += 1;
      }
    });
    return count;
  }

  step(ctx: GameModeContext, dtSeconds: number): void {
    const alivePlayers = this.alivePlayersBuf;
    const hostiles = this.hostilesBuf;
    const npcList = this.npcListBuf;
    const toRemove = this.toRemoveBuf;
    alivePlayers.length = 0;
    hostiles.length = 0;
    npcList.length = 0;
    toRemove.length = 0;

    ctx.state.players.forEach((p) => {
      if (p.alive) {
        alivePlayers.push(p);
      }
    });

    ctx.state.npcs.forEach((npc) => {
      npcList.push(npc);
      if (npc.alive && (npc.role === 'attacker' || npc.role === 'boss')) {
        hostiles.push(npc);
      }
    });

    let solidBoxes: readonly WorldBox[] = [];
    let solidBoxGrid: SpatialBoxGrid | undefined;
    let staticCircleGrid: SpatialCircleGrid | undefined;
    let mapCircles: readonly CircleCollider2D[] = [];
    let structureSnapshots: readonly StructureSnapshot[] = [];

    if (hostiles.length > 0) {
      this.flowRebuildCooldownSeconds = Math.max(
        0,
        this.flowRebuildCooldownSeconds - dtSeconds
      );
      const mapCol = ctx.getMapCollision();
      structureSnapshots = ctx.collectStructureSnapshots();
      this.ensureStructureCache(structureSnapshots);

      const urgentReady = this.flowUrgent && this.flowRebuildCooldownSeconds <= 0.1;
      const shouldRebuildFlow =
        this.flowField === null ||
        (this.flowDirty && (urgentReady || this.flowRebuildCooldownSeconds <= 0));
      if (shouldRebuildFlow) {
        const trigger = this.flowField === null ? 'match_start' : this.pendingFlowTrigger;
        const startMs = performance.now();
        this.flowField = buildDualPassFlowField({
          mapSize: ctx.map.playableSize,
          movementBoxes: mapCol.movementBoxes,
          movementCircles: mapCol.movementCircles,
          structures: structureSnapshots,
          resolveDefinition: getStructureDefinition,
        });
        recordFlowFieldRebuild(trigger, Math.max(0, performance.now() - startMs));
        this.flowDirty = false;
        this.flowUrgent = false;
        this.pendingFlowTrigger = 'other';
        this.flowRebuildCooldownSeconds = 0.15;
      }

      solidBoxGrid = ctx.getSolidBoxGrid?.();
      staticCircleGrid = ctx.getStaticCircleGrid?.();
      if (!solidBoxGrid) {
        const structBoxes = ctx.getStructureColliders();
        solidBoxes =
          mapCol.movementBoxes.length > 0
            ? [...structBoxes, ...mapCol.movementBoxes]
            : structBoxes;
      }
      mapCircles = mapCol.movementCircles;
      this.rebuildSharedActorColliders(hostiles, alivePlayers);
    }

    for (let i = 0; i < npcList.length; i += 1) {
      const npc = npcList[i];
      let rt = this.runtime.get(npc.id);
      if (!rt) {
        this.registerNpc(npc.id);
        rt = this.runtime.get(npc.id);
      }
      if (!rt) {
        continue;
      }

      if (!npc.alive) {
        npc.action = 'downed';
        rt.deathTimer -= dtSeconds;
        if (rt.deathTimer <= 0 && (npc.role === 'attacker' || npc.role === 'boss')) {
          toRemove.push(npc.id);
        }
        continue;
      }

      const arch = getNpcArchetype(npc.archetypeId);
      if (!arch) {
        continue;
      }

      rt.attackCooldown = Math.max(0, rt.attackCooldown - dtSeconds);
      rt.specialCooldown = Math.max(0, rt.specialCooldown - dtSeconds);

      if (npc.role === 'defender') {
        this.stepDefenderNpc(ctx, npc, arch, rt, hostiles, dtSeconds);
        continue;
      }

      if (npc.role === 'attacker' || npc.role === 'boss') {
        this.stepHostileNpc(
          ctx,
          npc,
          arch,
          rt,
          alivePlayers,
          structureSnapshots,
          solidBoxes,
          solidBoxGrid,
          staticCircleGrid,
          mapCircles,
          dtSeconds
        );
      }
    }

    this.stepTurrets(ctx, hostiles, dtSeconds);

    for (let i = 0; i < toRemove.length; i += 1) {
      const id = toRemove[i];
      this.unregisterNpc(id);
      ctx.removeNpc(id);
    }
  }

  private stepTurrets(
    ctx: GameModeContext,
    hostiles: readonly NpcSchema[],
    dtSeconds: number
  ): void {
    if (this.turretRuntime.size === 0) {
      return;
    }
    this.turretRuntime.forEach((tr, structId) => {
      const struct = ctx.state.structures.get(structId);
      const def = struct ? getStructureDefinition(struct.structureId) : undefined;
      const turret = def?.turret;
      if (!struct || !turret) {
        this.turretRuntime.delete(structId);
        return;
      }
      tr.cooldownSeconds = Math.max(0, tr.cooldownSeconds - dtSeconds);
      if (tr.pendingShot) {
        tr.pendingShot.remainingSeconds -= dtSeconds;
        if (tr.pendingShot.remainingSeconds <= 0) {
          const shot = tr.pendingShot;
          tr.pendingShot = null;
          const target = ctx.state.npcs.get(shot.targetNpcId);
          const tx = target && target.alive ? target.x : shot.fallbackPos.x;
          const ty = target && target.alive ? target.y + 0.65 : shot.fallbackPos.y;
          const tz = target && target.alive ? target.z : shot.fallbackPos.z;
          const projDef = getProjectileDefinition(shot.projectileId);
          const speed = projDef?.physics.speedMetersPerSec ?? 28;
          const gravity = projDef?.physics.gravityMetersPerSec2 ?? 0;

          const rawDx = tx - struct.x;
          const rawDz = tz - struct.z;
          const rawHoriz = Math.hypot(rawDx, rawDz) || 1;
          const dirX = rawDx / rawHoriz;
          const dirZ = rawDz / rawHoriz;
          const origin: Vec3 = {
            x: struct.x + dirX * shot.muzzleExitRadius,
            y: shot.muzzleHeight,
            z: struct.z + dirZ * shot.muzzleExitRadius,
          };
          const dx = tx - origin.x;
          const dz = tz - origin.z;
          const horiz = Math.hypot(dx, dz);
          const flightTime = horiz / Math.max(1, speed);
          const dy = ty - origin.y + 0.5 * gravity * flightTime * flightTime;
          const len = Math.hypot(dx, dy, dz) || 1;
          ctx.spawnProjectile({
            ownerId: struct.id,
            definitionId: shot.projectileId,
            origin,
            direction: { x: dx / len, y: dy / len, z: dz / len },
            damageOverride: shot.damageOverride,
          });
        }
      }
      if (tr.cooldownSeconds > 0) {
        return;
      }

      let best: NpcSchema | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < hostiles.length; i += 1) {
        const npc = hostiles[i];
        if (!npc.alive) {
          continue;
        }
        const d = Math.hypot(npc.x - struct.x, npc.z - struct.z);
        if (d <= turret.rangeMeters && d < bestDist) {
          bestDist = d;
          best = npc;
        }
      }
      if (!best) {
        return;
      }

      const aimYaw = Math.atan2(best.x - struct.x, best.z - struct.z);
      const isArcane = struct.structureId === 'arcane_watchtower';
      const muzzleExitRadius = isArcane ? 0.55 : 0.92;
      const dx0 = best.x - struct.x;
      const dz0 = best.z - struct.z;
      const h0 = Math.hypot(dx0, dz0) || 1;
      const dirX0 = dx0 / h0;
      const dirZ0 = dz0 / h0;
      const muzzleHeight = turret.muzzleHeightMeters;

      tr.cooldownSeconds = turret.cooldownSeconds;
      tr.pendingShot = {
        remainingSeconds: turret.releaseOffsetSeconds,
        targetNpcId: best.id,
        projectileId: turret.projectileId,
        muzzleHeight,
        muzzleExitRadius,
        damageOverride: turret.damage,
        fallbackPos: { x: best.x, y: best.y + 0.7, z: best.z },
      };
      ctx.broadcastEvent(SERVER_EVENTS.STRUCTURE_ATTACK, {
        structureId: struct.id,
        structureTypeId: struct.structureId,
        targetId: best.id,
        aimYaw,
        x: struct.x,
        y: 0,
        z: struct.z,
        muzzleHeightMeters: muzzleHeight,
        muzzleX: struct.x + dirX0 * muzzleExitRadius,
        muzzleZ: struct.z + dirZ0 * muzzleExitRadius,
        targetX: best.x,
        targetY: best.y + 0.65,
        targetZ: best.z,
        fireVfxId: turret.fireVfxId,
      });
    });
  }

  private ensureStructureCache(snapshots: readonly StructureSnapshot[]): void {
    if (snapshots === this.cachedStructureSnapshots) {
      return;
    }
    this.cachedStructureSnapshots = snapshots;
    this.cachedStructuresById.clear();
    this.cachedKeepStructure = undefined;
    this.cachedDestructibles.length = 0;
    this.cachedStructureGrid.clear();

    for (let i = 0; i < snapshots.length; i += 1) {
      const s = snapshots[i];
      this.cachedStructuresById.set(s.id, s);
      const def = getStructureDefinition(s.structureId);
      if (def?.isCenterBase) {
        this.cachedKeepStructure = s;
      }
      const halfW = (def?.gridFootprint.widthCells ?? 1) * 0.5;
      const halfD = (def?.gridFootprint.depthCells ?? 1) * 0.5;
      const quarter = Math.round(Math.abs(s.rotationY) / (Math.PI / 2)) % 2;
      const ex = quarter === 1 ? halfD : halfW;
      const ez = quarter === 1 ? halfW : halfD;
      const minX = s.x - ex;
      const maxX = s.x + ex;
      const minZ = s.z - ez;
      const maxZ = s.z + ez;
      const isOpenGate =
        !def ||
        (s.interactionState === 'open' && def.interaction?.blocksMovementWhenOpen === false);

      const idx = this.cachedDestructibles.length;
      this.cachedDestructibles.push({ snapshot: s, minX, maxX, minZ, maxZ, isOpenGate });

      const minCx = Math.floor(minX * STRUCT_GRID_INV_CELL);
      const maxCx = Math.floor(maxX * STRUCT_GRID_INV_CELL);
      const minCz = Math.floor(minZ * STRUCT_GRID_INV_CELL);
      const maxCz = Math.floor(maxZ * STRUCT_GRID_INV_CELL);
      for (let cz = minCz; cz <= maxCz; cz += 1) {
        for (let cx = minCx; cx <= maxCx; cx += 1) {
          const key = packStructCellKey(cx, cz);
          let bucket = this.cachedStructureGrid.get(key);
          if (!bucket) {
            bucket = [];
            this.cachedStructureGrid.set(key, bucket);
          }
          bucket.push(idx);
        }
      }
    }

    if (this.structureVisitStamps.length < this.cachedDestructibles.length) {
      this.structureVisitStamps = new Uint32Array(this.cachedDestructibles.length);
      this.structureStamp = 0;
    }
  }

  private nextStructureStamp(): number {
    if (this.structureStamp === 0xffffffff) {
      this.structureVisitStamps.fill(0);
      this.structureStamp = 1;
      return 1;
    }
    this.structureStamp += 1;
    return this.structureStamp;
  }

  private nextLosInterval(): number {
    const slot = this.nextLosStaggerSlot % 4;
    this.nextLosStaggerSlot += 1;
    return 0.15 + slot * 0.025;
  }

  private rebuildSharedActorColliders(
    hostiles: readonly NpcSchema[],
    alivePlayers: readonly PlayerSchema[]
  ): void {
    this.sharedActorColliders.length = 0;
    this.hostileColliderIndex.clear();
    for (let i = 0; i < hostiles.length; i += 1) {
      const other = hostiles[i];
      if (!other.alive) {
        continue;
      }
      const otherArch = getNpcArchetype(other.archetypeId);
      this.hostileColliderIndex.set(other.id, this.sharedActorColliders.length);
      this.sharedActorColliders.push({
        id: other.id,
        x: other.x,
        z: other.z,
        radius: otherArch?.collisionRadius ?? 0.4,
      });
    }
    for (let i = 0; i < alivePlayers.length; i += 1) {
      const p = alivePlayers[i];
      this.sharedActorColliders.push({
        id: p.sessionId,
        x: p.x,
        z: p.z,
        radius: PLAYER_COLLISION_RADIUS,
      });
    }
  }

  private stepDefenderNpc(
    ctx: GameModeContext,
    npc: NpcSchema,
    arch: NpcArchetypeDefinition,
    rt: NpcRuntimeData,
    hostiles: readonly NpcSchema[],
    dtSeconds: number
  ): void {
    // Resolve pending arrow launch
    if (rt.pendingShot) {
      rt.pendingShot.remainingSeconds -= dtSeconds;
      if (rt.pendingShot.remainingSeconds <= 0) {
        const shot = rt.pendingShot;
        rt.pendingShot = null;
        const target = ctx.state.npcs.get(shot.targetNpcId);
        const targetArch = target ? getNpcArchetype(target.archetypeId) : undefined;
        const aimY = target
          ? target.y - 0.5 + (targetArch?.hitHeight ?? 1.6) * 0.55
          : shot.fallbackTargetPos.y;
        const tx = target && target.alive ? target.x : shot.fallbackTargetPos.x;
        const tz = target && target.alive ? target.z : shot.fallbackTargetPos.z;
        const dx = tx - npc.x;
        const dz = tz - npc.z;
        const aimYaw = Math.atan2(dx, dz);
        npc.rotationY = aimYaw;
        const dirX = Math.sin(aimYaw);
        const dirZ = Math.cos(aimYaw);
        const parapetExit = 1.28 / Math.max(Math.abs(dirX), Math.abs(dirZ), 0.01);
        const muzzleDist = parapetExit + 0.14;
        const origin: Vec3 = {
          x: npc.x + dirX * muzzleDist,
          y: npc.y + 0.75,
          z: npc.z + dirZ * muzzleDist,
        };
        const projDx = tx - origin.x;
        const projDy = aimY - origin.y;
        const projDz = tz - origin.z;
        const horiz = Math.hypot(projDx, projDz);
        const projDef = getProjectileDefinition(shot.projectileId);
        const speed = projDef?.physics.speedMetersPerSec ?? 24;
        const gravity = projDef?.physics.gravityMetersPerSec2 ?? 6.5;
        const flightTime = horiz / Math.max(1, speed);
        const leadDy = projDy + 0.5 * gravity * flightTime * flightTime;
        const len = Math.hypot(projDx, leadDy, projDz) || 1;
        ctx.spawnProjectile({
          ownerId: npc.id,
          definitionId: shot.projectileId,
          origin,
          direction: { x: projDx / len, y: leadDy / len, z: projDz / len },
          damageOverride: shot.damageOverride,
        });
      }
    }

    // Skip scanning all hostiles while firmly on cooldown with no pending shot
    if (!rt.pendingShot && rt.attackCooldown > 0.25) {
      if (rt.attackCooldown < arch.attackCooldownSeconds - 0.6) {
        npc.action = 'idle';
      }
      return;
    }

    // Acquire closest alive hostile in range (prioritizing threat nearest center Keep)
    let bestTarget: NpcSchema | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < hostiles.length; i += 1) {
      const enemy = hostiles[i];
      if (!enemy.alive) {
        continue;
      }
      const distToTower = Math.hypot(enemy.x - npc.x, enemy.z - npc.z);
      if (distToTower > arch.attackRangeMeters) {
        continue;
      }
      const distToBase = Math.hypot(enemy.x, enemy.z);
      const score = distToBase * 0.7 + distToTower * 0.3;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = enemy;
      }
    }

    if (!bestTarget) {
      if (!rt.pendingShot) {
        npc.action = 'idle';
      }
      return;
    }

    const dx = bestTarget.x - npc.x;
    const dz = bestTarget.z - npc.z;
    const nextYaw = Math.atan2(dx, dz);
    setNpcRotationY(npc, nextYaw);

    if (rt.attackCooldown > 0 || !arch.projectileId) {
      if (!rt.pendingShot && rt.attackCooldown < arch.attackCooldownSeconds - 0.6) {
        npc.action = 'idle';
      }
      return;
    }

    npc.rotationY = nextYaw;
    rt.attackCooldown = arch.attackCooldownSeconds;
    npc.action = 'attack';
    const targetArch = getNpcArchetype(bestTarget.archetypeId);
    const dirX = Math.sin(npc.rotationY);
    const dirZ = Math.cos(npc.rotationY);
    const parapetExit = 1.28 / Math.max(Math.abs(dirX), Math.abs(dirZ), 0.01);
    const muzzleDist = parapetExit + 0.14;
    const muzzle: Vec3 = {
      x: npc.x + dirX * muzzleDist,
      y: npc.y + 0.75,
      z: npc.z + dirZ * muzzleDist,
    };
    rt.pendingShot = {
      remainingSeconds: arch.attackReleaseOffsetSeconds,
      targetNpcId: bestTarget.id,
      projectileId: arch.projectileId,
      origin: muzzle,
      fallbackTargetPos: {
        x: bestTarget.x,
        y: bestTarget.y - 0.5 + (targetArch?.hitHeight ?? 1.6) * 0.55,
        z: bestTarget.z,
      },
      damageOverride: arch.attackDamage,
    };
    ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
      npcId: npc.id,
      archetypeId: npc.archetypeId,
      targetId: bestTarget.id,
      aimYaw: npc.rotationY,
      clipName: arch.animations.attack,
      x: npc.x,
      y: npc.y,
      z: npc.z,
      ...(arch.attackEffect
        ? {
            effectId: arch.attackEffect.shaderEffectId,
            radiusMeters: arch.attackEffect.radiusMeters,
            durationSeconds: arch.attackEffect.durationSeconds,
            colorPrimary: arch.attackEffect.colorPrimary,
            colorSecondary: arch.attackEffect.colorSecondary,
          }
        : {}),
    });
  }

  private stepHostileNpc(
    ctx: GameModeContext,
    npc: NpcSchema,
    arch: NpcArchetypeDefinition,
    rt: NpcRuntimeData,
    alivePlayers: readonly PlayerSchema[],
    allStructures: readonly StructureSnapshot[],
    solidBoxes: readonly WorldBox[],
    solidBoxGrid: SpatialBoxGrid | undefined,
    staticCircleGrid: SpatialCircleGrid | undefined,
    mapCircles: readonly CircleCollider2D[],
    dtSeconds: number
  ): void {
    // 1. Resolve pending boss special attack windup & AoE slam
    if (rt.pendingSpecial) {
      npc.action = 'special_attack';
      rt.pendingSpecial.remainingWindupSeconds -= dtSeconds;
      if (rt.pendingSpecial.remainingWindupSeconds <= 0) {
        const spec = rt.pendingSpecial;
        rt.pendingSpecial = null;
        this.resolveBossSpecialAoE(ctx, npc, spec, alivePlayers, allStructures);
      }
      return;
    }

    // 2. Resolve pending melee hit
    if (rt.pendingHit) {
      rt.pendingHit.remainingSeconds -= dtSeconds;
      if (rt.pendingHit.remainingSeconds <= 0) {
        const hit = rt.pendingHit;
        rt.pendingHit = null;
        if (hit.targetKind === 'player') {
          const target = ctx.state.players.get(hit.targetId);
          if (target && target.alive) {
            const dist = Math.hypot(target.x - npc.x, target.z - npc.z);
            if (dist <= arch.attackRangeMeters + PLAYER_COLLISION_RADIUS + 0.9) {
              ctx.damagePlayer(target.sessionId, hit.damage, npc.id, {
                x: target.x,
                y: target.y + 0.55,
                z: target.z,
              });
            }
          }
        } else {
          ctx.damageStructure(hit.targetId, hit.damage, npc.id);
        }
      }
    }

    // 3. Player proximity aggro check (staggered ~5 Hz LOS raycasts + grace window)
    const aggroPlayer = this.resolveAggroPlayer(
      npc,
      arch,
      rt,
      alivePlayers,
      solidBoxes,
      solidBoxGrid,
      dtSeconds
    );

    // 4. Boss Special Attack trigger
    if (
      arch.specialAttack &&
      rt.specialCooldown <= 0 &&
      !rt.pendingHit &&
      this.hasTargetWithinRange(npc, arch.specialAttack.rangeMeters, aggroPlayer)
    ) {
      const sa = arch.specialAttack;
      rt.specialCooldown = sa.cooldownSeconds;
      rt.attackCooldown = Math.max(rt.attackCooldown, sa.windupSeconds + 0.7);
      npc.action = 'special_attack';
      rt.pendingSpecial = {
        remainingWindupSeconds: sa.windupSeconds,
        centerX: npc.x,
        centerY: 0.05,
        centerZ: npc.z,
        radiusMeters: sa.radiusMeters,
        damage: sa.damage,
        structureDamageMultiplier: sa.structureDamageMultiplier,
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
        aimYaw: npc.rotationY,
        colorPrimary: sa.colorPrimary,
        colorSecondary: sa.colorSecondary,
      });
      return;
    }

    // 5. Pursue / attack aggroed player smoothly (no stop-start cooldown flicker)
    if (aggroPlayer) {
      const dx = aggroPlayer.x - npc.x;
      const dz = aggroPlayer.z - npc.z;
      const dist = Math.hypot(dx, dz);
      const nextYaw = dist > 0.05 ? Math.atan2(dx, dz) : npc.rotationY;
      if (dist > 0.05) {
        setNpcRotationY(npc, nextYaw);
      }

      const outerAttackRange = arch.attackRangeMeters + PLAYER_COLLISION_RADIUS;
      const innerStopRange = Math.max(
        arch.collisionRadius + PLAYER_COLLISION_RADIUS + 0.12,
        arch.attackRangeMeters * 0.72
      );

      // Start melee swing whenever in range and cooldown is ready
      if (rt.attackCooldown <= 0 && !rt.pendingHit && dist <= outerAttackRange) {
        npc.rotationY = nextYaw;
        rt.attackCooldown = arch.attackCooldownSeconds;
        npc.action = 'attack';
        rt.pendingHit = {
          remainingSeconds: arch.attackReleaseOffsetSeconds,
          targetKind: 'player',
          targetId: aggroPlayer.sessionId,
          damage: arch.attackDamage,
        };
        ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
          npcId: npc.id,
          archetypeId: npc.archetypeId,
          targetId: aggroPlayer.sessionId,
          aimYaw: npc.rotationY,
          clipName: arch.animations.attack,
          x: npc.x,
          y: npc.y,
          z: npc.z,
          ...(arch.attackEffect
            ? {
                effectId: arch.attackEffect.shaderEffectId,
                radiusMeters: arch.attackEffect.radiusMeters,
                durationSeconds: arch.attackEffect.durationSeconds,
                colorPrimary: arch.attackEffect.colorPrimary,
                colorSecondary: arch.attackEffect.colorSecondary,
              }
            : {}),
        });
        return;
      }

      // During committed swing, step slightly forward if target is backing away
      if (rt.pendingHit) {
        npc.action = 'attack';
        if (dist > arch.attackRangeMeters * 0.85) {
          this.moveNpcAlong(
            npc,
            dx / Math.max(0.01, dist),
            dz / Math.max(0.01, dist),
            arch.moveSpeed * 0.35,
            arch.collisionRadius,
            ctx.map.playableSize,
            solidBoxes,
            solidBoxGrid,
            staticCircleGrid,
            mapCircles,
            dtSeconds
          );
        }
        return;
      }

      // During cooldown, keep closing cleanly to innerStopRange instead of halting at outer edge
      if (dist <= innerStopRange) {
        npc.action = 'idle';
        return;
      }

      this.moveNpcAlong(
        npc,
        dx / Math.max(0.01, dist),
        dz / Math.max(0.01, dist),
        arch.moveSpeed,
        arch.collisionRadius,
        ctx.map.playableSize,
        solidBoxes,
        solidBoxGrid,
        staticCircleGrid,
        mapCircles,
        dtSeconds
      );
      npc.action = 'move';
      return;
    }

    // 6. Follow dual-pass flow field (maze path OR breach path toward gate/wall/keep)
    const guidance = this.flowField!.sampleGuidance(npc.x, npc.z);
    let targetStructure: StructureSnapshot | undefined;

    if (guidance.blockingStructureId) {
      targetStructure = this.cachedStructuresById.get(guidance.blockingStructureId);
    }
    if (!targetStructure && this.cachedKeepStructure) {
      targetStructure = this.cachedKeepStructure;
    }

    // If within melee reach of our target blocking structure or the Keep, attack it!
    if (targetStructure) {
      const distToStruct = distanceToStructureAabb(npc.x, npc.z, targetStructure);
      const isDirectTarget =
        guidance.mode === 'breach' ||
        guidance.mode === 'at_goal' ||
        targetStructure === this.cachedKeepStructure;
      if (isDirectTarget && distToStruct <= arch.attackRangeMeters + arch.collisionRadius + 0.15) {
        const nextYaw = Math.atan2(targetStructure.x - npc.x, targetStructure.z - npc.z);
        if (rt.attackCooldown <= 0 && !rt.pendingHit) {
          npc.rotationY = nextYaw;
          rt.attackCooldown = arch.attackCooldownSeconds;
          npc.action = 'attack';
          rt.pendingHit = {
            remainingSeconds: arch.attackReleaseOffsetSeconds,
            targetKind: 'structure',
            targetId: targetStructure.id,
            damage: Math.max(1, Math.round(arch.attackDamage * arch.structureDamageMultiplier)),
          };
          ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
            npcId: npc.id,
            archetypeId: npc.archetypeId,
            targetId: targetStructure.id,
            aimYaw: npc.rotationY,
            clipName: arch.animations.attack,
            x: npc.x,
            y: npc.y,
            z: npc.z,
            ...(arch.attackEffect
              ? {
                  effectId: arch.attackEffect.shaderEffectId,
                  radiusMeters: arch.attackEffect.radiusMeters,
                  durationSeconds: arch.attackEffect.durationSeconds,
                  colorPrimary: arch.attackEffect.colorPrimary,
                  colorSecondary: arch.attackEffect.colorSecondary,
                }
              : {}),
          });
        } else if (!rt.pendingHit) {
          setNpcRotationY(npc, nextYaw);
          npc.action = 'idle';
        }
        return;
      }
    }

    // Also check if another destructible structure right in front is blocking movement in breach mode
    if (guidance.mode === 'breach') {
      const nearestStruct = this.findNearestDestructibleInReach(
        npc.x,
        npc.z,
        arch.attackRangeMeters + arch.collisionRadius
      );
      if (nearestStruct) {
        const nextYaw = Math.atan2(nearestStruct.x - npc.x, nearestStruct.z - npc.z);
        if (rt.attackCooldown <= 0 && !rt.pendingHit) {
          npc.rotationY = nextYaw;
          rt.attackCooldown = arch.attackCooldownSeconds;
          npc.action = 'attack';
          rt.pendingHit = {
            remainingSeconds: arch.attackReleaseOffsetSeconds,
            targetKind: 'structure',
            targetId: nearestStruct.id,
            damage: Math.max(1, Math.round(arch.attackDamage * arch.structureDamageMultiplier)),
          };
          ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
            npcId: npc.id,
            archetypeId: npc.archetypeId,
            targetId: nearestStruct.id,
            aimYaw: npc.rotationY,
            clipName: arch.animations.attack,
            x: npc.x,
            y: npc.y,
            z: npc.z,
            ...(arch.attackEffect
              ? {
                  effectId: arch.attackEffect.shaderEffectId,
                  radiusMeters: arch.attackEffect.radiusMeters,
                  durationSeconds: arch.attackEffect.durationSeconds,
                  colorPrimary: arch.attackEffect.colorPrimary,
                  colorSecondary: arch.attackEffect.colorSecondary,
                }
              : {}),
          });
        } else {
          setNpcRotationY(npc, nextYaw);
        }
        return;
      }
    }

    if (Math.abs(guidance.dirX) > 1e-3 || Math.abs(guidance.dirZ) > 1e-3) {
      setNpcRotationY(npc, Math.atan2(guidance.dirX, guidance.dirZ));
      this.moveNpcAlong(
        npc,
        guidance.dirX,
        guidance.dirZ,
        arch.moveSpeed,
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

  private resolveAggroPlayer(
    npc: NpcSchema,
    arch: NpcArchetypeDefinition,
    rt: NpcRuntimeData,
    alivePlayers: readonly PlayerSchema[],
    solidBoxes: readonly WorldBox[],
    solidBoxGrid: SpatialBoxGrid | undefined,
    dtSeconds: number
  ): PlayerSchema | null {
    if (arch.aggroRadiusMeters <= 0 || alivePlayers.length === 0) {
      rt.aggroPlayerId = null;
      rt.aggroGraceSeconds = 0;
      rt.lastLosTargetId = null;
      return null;
    }

    rt.losCheckCooldown = Math.max(0, rt.losCheckCooldown - dtSeconds);
    const closeRange = arch.attackRangeMeters + PLAYER_COLLISION_RADIUS + 0.5;

    const raycastLos = (p: PlayerSchema): boolean => {
      const start = { x: npc.x, y: 0.9, z: npc.z };
      const end = { x: p.x, y: 0.9, z: p.z };
      const hit = solidBoxGrid
        ? findEarliestBoxHitInGrid(start, end, solidBoxGrid)
        : findEarliestBoxHit(start, end, solidBoxes);
      return hit === null;
    };

    if (rt.aggroPlayerId) {
      let existing: PlayerSchema | undefined;
      for (let i = 0; i < alivePlayers.length; i += 1) {
        if (alivePlayers[i].sessionId === rt.aggroPlayerId) {
          existing = alivePlayers[i];
          break;
        }
      }
      if (existing) {
        const dist = Math.hypot(existing.x - npc.x, existing.z - npc.z);
        if (dist <= arch.leashRadiusMeters) {
          let hasLos: boolean;
          if (dist <= closeRange) {
            hasLos = true;
            rt.lastLosTargetId = existing.sessionId;
            rt.lastLosResult = true;
          } else if (rt.losCheckCooldown <= 0 || rt.lastLosTargetId !== existing.sessionId) {
            hasLos = raycastLos(existing);
            rt.lastLosTargetId = existing.sessionId;
            rt.lastLosResult = hasLos;
            rt.losCheckCooldown = this.nextLosInterval();
          } else {
            hasLos = rt.lastLosResult;
          }

          if (hasLos) {
            rt.aggroGraceSeconds = AGGRO_LOS_GRACE_SECONDS;
            return existing;
          }
          rt.aggroGraceSeconds = Math.max(0, rt.aggroGraceSeconds - dtSeconds);
          if (rt.aggroGraceSeconds > 0) {
            return existing;
          }
        }
      }
      rt.aggroPlayerId = null;
      rt.aggroGraceSeconds = 0;
      rt.lastLosTargetId = null;
    }

    const canRaycast = rt.losCheckCooldown <= 0;
    let didRaycast = false;
    let best: PlayerSchema | null = null;
    let bestDist = arch.aggroRadiusMeters;
    for (let i = 0; i < alivePlayers.length; i += 1) {
      const p = alivePlayers[i];
      const dist = Math.hypot(p.x - npc.x, p.z - npc.z);
      if (dist > bestDist) {
        continue;
      }
      if (dist <= closeRange) {
        bestDist = dist;
        best = p;
        continue;
      }
      if (!canRaycast) {
        continue;
      }
      didRaycast = true;
      if (raycastLos(p)) {
        bestDist = dist;
        best = p;
      }
    }
    if (didRaycast) {
      rt.losCheckCooldown = this.nextLosInterval();
    }
    rt.aggroPlayerId = best?.sessionId ?? null;
    rt.aggroGraceSeconds = best ? AGGRO_LOS_GRACE_SECONDS : 0;
    rt.lastLosTargetId = best?.sessionId ?? null;
    rt.lastLosResult = Boolean(best);
    return best;
  }

  private hasTargetWithinRange(
    npc: NpcSchema,
    rangeMeters: number,
    aggroPlayer: PlayerSchema | null
  ): boolean {
    if (aggroPlayer && Math.hypot(aggroPlayer.x - npc.x, aggroPlayer.z - npc.z) <= rangeMeters) {
      return true;
    }
    const structReach = rangeMeters * 0.8;
    const minCx = Math.floor((npc.x - structReach) * STRUCT_GRID_INV_CELL);
    const maxCx = Math.floor((npc.x + structReach) * STRUCT_GRID_INV_CELL);
    const minCz = Math.floor((npc.z - structReach) * STRUCT_GRID_INV_CELL);
    const maxCz = Math.floor((npc.z + structReach) * STRUCT_GRID_INV_CELL);
    const stamp = this.nextStructureStamp();

    for (let cz = minCz; cz <= maxCz; cz += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const bucket = this.cachedStructureGrid.get(packStructCellKey(cx, cz));
        if (!bucket) {
          continue;
        }
        for (let i = 0; i < bucket.length; i += 1) {
          const idx = bucket[i];
          if (this.structureVisitStamps[idx] === stamp) {
            continue;
          }
          this.structureVisitStamps[idx] = stamp;
          const entry = this.cachedDestructibles[idx];
          if (
            distanceToAabb2D(
              npc.x,
              npc.z,
              entry.minX,
              entry.maxX,
              entry.minZ,
              entry.maxZ
            ) <= structReach
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private resolveBossSpecialAoE(
    ctx: GameModeContext,
    npc: NpcSchema,
    spec: PendingSpecialAttack,
    alivePlayers: readonly PlayerSchema[],
    structures: readonly StructureSnapshot[]
  ): void {
    for (let i = 0; i < alivePlayers.length; i += 1) {
      const p = alivePlayers[i];
      if (Math.hypot(p.x - spec.centerX, p.z - spec.centerZ) <= spec.radiusMeters) {
        ctx.damagePlayer(p.sessionId, spec.damage, npc.id, {
          x: p.x,
          y: p.y + 0.6,
          z: p.z,
        });
      }
    }
    const structDmg = Math.max(1, Math.round(spec.damage * spec.structureDamageMultiplier));
    for (let i = 0; i < structures.length; i += 1) {
      const s = structures[i];
      if (distanceToStructureAabb(spec.centerX, spec.centerZ, s) <= spec.radiusMeters) {
        ctx.damageStructure(s.id, structDmg, npc.id);
      }
    }
  }

  private findNearestDestructibleInReach(
    x: number,
    z: number,
    reach: number
  ): StructureSnapshot | null {
    const minCx = Math.floor((x - reach) * STRUCT_GRID_INV_CELL);
    const maxCx = Math.floor((x + reach) * STRUCT_GRID_INV_CELL);
    const minCz = Math.floor((z - reach) * STRUCT_GRID_INV_CELL);
    const maxCz = Math.floor((z + reach) * STRUCT_GRID_INV_CELL);
    const stamp = this.nextStructureStamp();
    let best: StructureSnapshot | null = null;
    let bestDist = reach;

    for (let cz = minCz; cz <= maxCz; cz += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const bucket = this.cachedStructureGrid.get(packStructCellKey(cx, cz));
        if (!bucket) {
          continue;
        }
        for (let i = 0; i < bucket.length; i += 1) {
          const idx = bucket[i];
          if (this.structureVisitStamps[idx] === stamp) {
            continue;
          }
          this.structureVisitStamps[idx] = stamp;
          const entry = this.cachedDestructibles[idx];
          if (entry.isOpenGate) {
            continue;
          }
          const dist = distanceToAabb2D(
            x,
            z,
            entry.minX,
            entry.maxX,
            entry.minZ,
            entry.maxZ
          );
          if (dist <= bestDist) {
            bestDist = dist;
            best = entry.snapshot;
          }
        }
      }
    }
    return best;
  }

  private moveNpcAlong(
    npc: NpcSchema,
    dirX: number,
    dirZ: number,
    moveSpeed: number,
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
      npc.x + dirX * moveSpeed * dtSeconds,
      npc.z + dirZ * moveSpeed * dtSeconds,
      radius,
      solidBoxes,
      this.sharedActorColliders,
      half,
      mapCircles,
      solidBoxGrid,
      {
        excludeActorId: npc.id,
        staticCircleGrid,
      }
    );
    npc.x = clamped.x;
    npc.z = clamped.z;
    const idx = this.hostileColliderIndex.get(npc.id);
    if (idx !== undefined) {
      const collider = this.sharedActorColliders[idx];
      collider.x = npc.x;
      collider.z = npc.z;
    }
  }
}
